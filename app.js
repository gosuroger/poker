// Texas Hold'em - Finished implementation according to reqs.txt
// Plain HTML + JS + CSS. Comments and variable names in English.

const SUITS = ['♠','♥','♦','♣'];
const SUIT_CLASSES = {'♠':'suit-spades','♥':'suit-hearts','♦':'suit-diamonds','♣':'suit-clubs'};
const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];

function createDeck(){const d=[];for(const s of SUITS)for(const r of RANKS)d.push({suit:s,rank:r});return d}

let state = {
  deck: createDeck(),
  selectedTemp: [], // temporary selected before confirm
  p1: [],
  p2: [],
  step: 0, // 0 select p1, 1 select p2, 2 dealt
  burn: [],
  board: [],
  lastDeal: null,
  simulationResult: null,
  repeatN: 1,
  winner: null,
  winningCards: []
};

// try to load last deal from localStorage so Repeat works after page reloads
try{
  const raw = localStorage.getItem('texas_lastDeal');
  if(raw){
    const parsed = JSON.parse(raw);
    if(parsed && (parsed.board || parsed.p1 || parsed.p2)){
      state.lastDeal = {burn: parsed.burn||[], board: parsed.board||[], p1: parsed.p1||[], p2: parsed.p2||[]};
    }
  }
}catch(e){/* ignore storage errors */}

function $(s){return document.querySelector(s)}

function resetState(){state={deck:createDeck(),selectedTemp:[],p1:[],p2:[],step:0,burn:[],board:[],lastDeal:null,winner:null,winningCards:[]}} 

// clear stored last deal and reset state
function clearAndReset(){
  try{ localStorage.removeItem('texas_lastDeal'); }catch(e){}
  resetState();
}

// Render main UI
function isSameCard(a,b){
  return a && b && a.rank===b.rank && a.suit===b.suit;
}

function render(){
  const app=$('#app');app.innerHTML='';
  const container=document.createElement('div');container.className='container';
  const header=document.createElement('div');header.className='header';header.innerHTML='<h1>Texas Hold\'em Poker</h1>';container.appendChild(header);

  const table=document.createElement('div');table.className='table';
  const playersRow=document.createElement('div');playersRow.className='row players';

  // Player areas left / center board / player area right
  const leftCol = renderPlayerArea(1);
  const centerCol = document.createElement('div');centerCol.className='center-board';
  const rightCol = renderPlayerArea(2);

  // build center board with labels: FLOP (3), TURN (1), RIVER (1)
  const boardWrap=document.createElement('div');boardWrap.className='board-wrap';
  const flopGroup=document.createElement('div');flopGroup.className='board-group';
  const flopLabel=document.createElement('div');flopLabel.className='board-label';flopLabel.textContent='FLOP';flopGroup.appendChild(flopLabel);
  const flopCards=document.createElement('div');flopCards.className='board-cards';
  for(let i=0;i<3;i++){const c = state.board[i];const win = state.winningCards.some(w=>isSameCard(w,c));flopCards.appendChild(renderCardElem(c,{winner:win}))}
  flopGroup.appendChild(flopCards);

  const turnGroup=document.createElement('div');turnGroup.className='board-group';
  const turnLabel=document.createElement('div');turnLabel.className='board-label';turnLabel.textContent='TURN';turnGroup.appendChild(turnLabel);
  const turnCards=document.createElement('div');turnCards.className='board-cards';const c3=state.board[3];const win3 = state.winningCards.some(w=>isSameCard(w,c3));turnCards.appendChild(renderCardElem(c3,{winner:win3}));turnGroup.appendChild(turnCards);

  const riverGroup=document.createElement('div');riverGroup.className='board-group';
  const riverLabel=document.createElement('div');riverLabel.className='board-label';riverLabel.textContent='RIVER';riverGroup.appendChild(riverLabel);
  const riverCards=document.createElement('div');riverCards.className='board-cards';const c4=state.board[4];const win4 = state.winningCards.some(w=>isSameCard(w,c4));riverCards.appendChild(renderCardElem(c4,{winner:win4}));riverGroup.appendChild(riverCards);

  boardWrap.appendChild(flopGroup);boardWrap.appendChild(turnGroup);boardWrap.appendChild(riverGroup);

  // burned small under board
  const burnedWrap=document.createElement('div');burnedWrap.className='burned-wrap';
  const burnedLabel=document.createElement('div');burnedLabel.className='burned-label';burnedLabel.textContent='BURNED';burnedWrap.appendChild(burnedLabel);
  const burnedCards=document.createElement('div');burnedCards.className='burned-cards';
  for(const b of state.burn){const win = state.winningCards.some(w=>isSameCard(w,b));const bc = renderCardElem(b,{small:true,winner:win});bc.classList.add('burn-small');burnedCards.appendChild(bc)}
  burnedWrap.appendChild(burnedCards);

  centerCol.appendChild(boardWrap);centerCol.appendChild(burnedWrap);

  playersRow.appendChild(leftCol);playersRow.appendChild(centerCol);playersRow.appendChild(rightCol);
  table.appendChild(playersRow);

  // Controls and status
  const ctrls=document.createElement('div');ctrls.className='controls';
  // require exactly 2 selected before confirming P1
  if(state.step===0 && state.selectedTemp.length===2){
    const btn=document.createElement('button');btn.textContent='Confirm Player 1';btn.className='primary';
    btn.onclick=()=>{state.p1=state.selectedTemp.slice();state.selectedTemp=[];state.step=1;state.deck=state.deck.filter(d=>!state.p1.some(p=>p.rank===d.rank&&p.suit===d.suit));render()};
    ctrls.appendChild(btn);
  }
  // for player 2: allow selection into selectedTemp and confirm
  if(state.step===1 && state.selectedTemp.length===2){
    const btn2=document.createElement('button');btn2.textContent='Confirm Player 2';btn2.className='primary';
    btn2.onclick=()=>{state.p2=state.selectedTemp.slice();state.selectedTemp=[];state.step=2;state.deck=state.deck.filter(d=>!state.p2.some(p=>p.rank===d.rank&&p.suit===d.suit));doDeal();render()};
    ctrls.appendChild(btn2);
  }
  if(state.step===1 && state.p2.length<2){
    const rnd=document.createElement('button');rnd.textContent='Random for P2';
    // Random for P2 now auto-confirms and proceeds to deal
    rnd.onclick=()=>{ randomAssignP2(); /* randomAssignP2 will call doDeal() */ render(); };
    ctrls.appendChild(rnd)
  }
  // Show Repeat and Reset only after a deal (step===2)
  if(state.step===2){
    // wrapper for repeat controls (popover will be absolutely positioned relative to controls)
    ctrls.style.position = 'relative';

    // single repeat
    const rSingle = document.createElement('button'); rSingle.textContent = 'Repeat Deal';
    rSingle.onclick = ()=>{ repeatDeal(); render(); };
    ctrls.appendChild(rSingle);

  // Repeat N popover button
  const rMany = document.createElement('button'); rMany.textContent = 'Repeat N times';
    ctrls.appendChild(rMany);

    // Reset
    const r2=document.createElement('button');r2.textContent='Reset';r2.onclick=()=>{clearAndReset();render()};
    ctrls.appendChild(r2);

    // popover menu (created on demand)
    rMany.onclick = (e)=>{
      // avoid multiple popovers
      if(ctrls.querySelector('.repeat-menu')) return;
      const menu = document.createElement('div'); menu.className='repeat-menu';
      const opts = [10,100,1000];
      opts.forEach(v=>{
        const b = document.createElement('button'); b.textContent = `${v}x`; b.className='repeat-opt';
        b.onclick = (ev)=>{ ev.stopPropagation();
          if(v>100000 && !confirm('Running a large number of simulations may take a long time. Continue?')){ menu.remove(); return }
          state.simulationResult = simulateRepeat(v);
          menu.remove(); render();
        };
        menu.appendChild(b);
      });
      // close on outer click
      const closeHandler = (ev)=>{ if(!menu.contains(ev.target) && ev.target!==rMany){ menu.remove(); document.removeEventListener('click', closeHandler); } };
      setTimeout(()=>document.addEventListener('click', closeHandler),0);
      ctrls.appendChild(menu);
      e.stopPropagation();
    };
  }
  table.appendChild(ctrls);

  const status=document.createElement('div');status.className='status';
  if(state.winner){status.textContent=`Winner: ${state.winner}`} 
  if(state.simulationResult){
    const p = document.createElement('pre');p.style.whiteSpace='pre-wrap';p.style.textAlign='center';p.textContent=state.simulationResult;status.appendChild(document.createElement('br'));status.appendChild(p);
  }
  table.appendChild(status);

  container.appendChild(table);

  // Card selection grid (always shown but interactive depending on step)
  container.appendChild(renderGrid());

  app.appendChild(container);
}

function renderPlayerArea(num){
  const wrap=document.createElement('div');wrap.className='player';
  const title=document.createElement('h3');title.textContent=`Player ${num}`;wrap.appendChild(title);
  const handDiv=document.createElement('div');handDiv.className='cards';
  // Always display two slots (fixed size) - show placeholders if missing
  const slotCards = [];
  if(num===1){ // show selectedTemp during selection, then p1
    const source = (state.step===0)?state.selectedTemp:state.p1;
    for(let i=0;i<2;i++){slotCards.push(source[i]||null)}
  } else {
    for(let i=0;i<2;i++){slotCards.push(state.p2[i]||null)}
  }
  for(const c of slotCards){
    // mark per-player best cards
    let win=false;
    if(num===1 && state.p1Best && state.p1Best.cards) win = state.p1Best.cards.some(w=>isSameCard(w,c));
    if(num===2 && state.p2Best && state.p2Best.cards) win = state.p2Best.cards.some(w=>isSameCard(w,c));
    if(c) handDiv.appendChild(renderCardElem(c,{winner:win}));
    else handDiv.appendChild(renderCardElem(null,{placeholder:true}));
  }
  // for player 2: keep pocket display only (Random control is in the main controls area)
  // ...existing code...
  wrap.appendChild(handDiv);
  // display best hand name under player's cards (after deal)
  const nameDiv=document.createElement('div');nameDiv.className='hand-name';
  if(state.step>=2){
    if(num===1 && state.p1Best) nameDiv.textContent = state.p1Best.name;
    if(num===2 && state.p2Best) nameDiv.textContent = state.p2Best.name;
  }
  wrap.appendChild(nameDiv);
  return wrap;
}

function renderCardElem(card,opts={}){
  const {small=false,winner=false,placeholder=false} = opts;
  const d=document.createElement('div');d.className='card';
  if(placeholder){d.classList.add('card-placeholder');d.textContent='';return d}
  if(!card){d.textContent='';return d}
  d.textContent=card.rank+card.suit; if(card) d.classList.add(SUIT_CLASSES[card.suit]);
  if(small) d.classList.add('burn-small');
  if(winner) d.classList.add('winner');
  return d;
}

// Grid
function renderGrid(){
  const wrap=document.createElement('div');wrap.className='card-grid';
  const table=document.createElement('table');
  const thead=document.createElement('thead');const trh=document.createElement('tr');trh.appendChild(document.createElement('th'));
  for(const r of RANKS){const th=document.createElement('th');th.textContent=r;trh.appendChild(th)}thead.appendChild(trh);table.appendChild(thead);
  const tbody=document.createElement('tbody');
  for(const s of SUITS){const tr=document.createElement('tr');const th=document.createElement('th');th.textContent=s;tr.appendChild(th);
    for(const r of RANKS){const td=document.createElement('td');const card={rank:r,suit:s};
      const alreadyPicked = state.p1.concat(state.p2).some(c=>c.rank===r&&c.suit===s);
      const available = state.deck.some(c=>c.rank===r&&c.suit===s) && !alreadyPicked;
      const cdiv=document.createElement('div');cdiv.className='card';cdiv.textContent=card.rank+card.suit;cdiv.classList.add(SUIT_CLASSES[card.suit]);
      if(alreadyPicked){
        cdiv.classList.add('card-unavailable')
      } else if(state.selectedTemp.some(c=>c.rank===r&&c.suit===s)){
        // allow toggling off selected temp cards
        cdiv.classList.add('temp-selected'); cdiv.classList.add('selectable'); cdiv.onclick=()=>{onGridClick(card)}
      } else if(available){
        cdiv.classList.add('selectable');cdiv.onclick=()=>{onGridClick(card)}
      }
      td.appendChild(cdiv);tr.appendChild(td)}tbody.appendChild(tr)}table.appendChild(tbody);wrap.appendChild(table);return wrap;
}

function onGridClick(card){
  // toggle behavior: use selectedTemp as staging area in both selection steps
  if(state.step===0 || state.step===1){
    // prevent selecting a card already assigned to p1 (when selecting p2) or already assigned
    if(state.step===1 && state.p1.some(c=>c.rank===card.rank&&c.suit===card.suit)) return;
    const idx = state.selectedTemp.findIndex(c=>c.rank===card.rank&&c.suit===card.suit);
    if(idx>=0){ // toggle off
      state.selectedTemp.splice(idx,1);
    } else {
      if(state.selectedTemp.length<2) state.selectedTemp.push(card);
    }
  }
  render();
}

function randomAssignP2ToSelected(){
  // assign two random available cards into selectedTemp for P2 confirmation
  const available = state.deck.filter(c=>!state.p1.some(p=>p.rank===c.rank&&p.suit===c.suit));
  state.selectedTemp = [];
  while(state.selectedTemp.length<2 && available.length>0){
    const i = Math.floor(Math.random()*available.length);
    state.selectedTemp.push(available.splice(i,1)[0]);
  }
}

function randomAssignP2(){
  const available = state.deck.filter(c=>!state.p1.some(p=>p.rank===c.rank&&p.suit===c.suit));
  while(state.p2.length<2){const idx=Math.floor(Math.random()*available.length);const c=available.splice(idx,1)[0];state.p2.push(c);state.deck=state.deck.filter(d=>!(d.rank===c.rank&&d.suit===c.suit));}
  // auto-confirm: proceed to deal immediately after assigning random pockets
  doDeal();
  render();
}

function doDeal(){
  // shuffle remaining deck
  const remaining = shuffle(state.deck.slice());
  const seq = remaining.slice(0,8);
  state.burn = [seq[0], seq[4], seq[6]];
  state.board = [seq[1], seq[2], seq[3], seq[5], seq[7]];
  state.lastDeal = {burn:state.burn.slice(), board:state.board.slice(), p1:state.p1.slice(), p2:state.p2.slice()};
  // persist lastDeal so Repeat works after reload
  try{ localStorage.setItem('texas_lastDeal', JSON.stringify(state.lastDeal)); }catch(e){}
  state.step=2;evaluateHands();
}

function repeatDeal(){
  // Repeat should re-deal community cards (burn/flop/turn/river) using the same players' hands.
  if(!state.p1 || state.p1.length<2 || !state.p2 || state.p2.length<2) return; // nothing to repeat
  // rebuild deck excluding player cards
  state.deck = createDeck().filter(d=>!
    (state.p1.concat(state.p2).some(p=>p.rank===d.rank&&p.suit===d.suit))
  );
  const remaining = shuffle(state.deck.slice());
  const seq = remaining.slice(0,8);
  state.burn = [seq[0], seq[4], seq[6]];
  state.board = [seq[1], seq[2], seq[3], seq[5], seq[7]];
  // persist as lastDeal
  state.lastDeal = {burn:state.burn.slice(), board:state.board.slice(), p1:state.p1.slice(), p2:state.p2.slice()};
  try{ localStorage.setItem('texas_lastDeal', JSON.stringify(state.lastDeal)); }catch(e){}
  state.step = 2; evaluateHands();
}

// Run N simulated repeats of the deal using current p1/p2; return text summary
function simulateRepeat(n){
  if(!state.p1 || state.p1.length<2 || !state.p2 || state.p2.length<2) return 'No pockets to simulate.';
  let p1wins=0,p2wins=0,draws=0;
  for(let i=0;i<n;i++){
    // rebuild deck excluding player cards
    const deck = createDeck().filter(d=>!
      (state.p1.concat(state.p2).some(p=>p.rank===d.rank&&p.suit===d.suit))
    );
    const seq = shuffle(deck.slice()).slice(0,8);
    const burn = [seq[0], seq[4], seq[6]];
    const board = [seq[1], seq[2], seq[3], seq[5], seq[7]];
    const eval1 = bestHand(state.p1.concat(board));
    const eval2 = bestHand(state.p2.concat(board));
    const cmp = compareEval(eval1,eval2);
    if(cmp>0) p1wins++; else if(cmp<0) p2wins++; else draws++;
  }
  const total = p1wins+p2wins+draws;
  const p1pct = ((p1wins/total)*100).toFixed(2);
  const p2pct = ((p2wins/total)*100).toFixed(2);
  const dsp = `Rozdanie powtórzono ${total} razy. Gracz 1 wygrał ${p1wins} razy (${p1pct}%), Gracz 2 wygrał ${p2wins} razy (${p2pct}%), Remisów: ${draws}.`;
  return dsp;
}

function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

// Hand evaluation helpers
const HAND_ORDER = ['High Card','Pair','Two Pair','Three of a Kind','Straight','Flush','Full House','Four of a Kind','Straight Flush'];

function rankValue(name){return HAND_ORDER.indexOf(name)}

function evaluateHands(){
  const eval1 = bestHand(state.p1.concat(state.board));
  const eval2 = bestHand(state.p2.concat(state.board));
  state.p1Best = eval1;
  state.p2Best = eval2;
  const cmp = compareEval(eval1,eval2);
  if(cmp>0){state.winner='Player 1';state.winningCards=eval1.cards}
  else if(cmp<0){state.winner='Player 2';state.winningCards=eval2.cards}
  else {state.winner='Draw';state.winningCards=eval1.cards}
}

function bestHand(cards){const combos=k_combinations(cards,5);let best=null;for(const comb of combos){const e=evaluate5(comb);e.cards=comb;if(!best||compareEval(e,best)>0)best=e}return best}

function evaluate5(cards){
  const ranks = cards.map(c=>RANKS.indexOf(c.rank)).sort((a,b)=>b-a);
  const suits = cards.map(c=>c.suit);
  const counts={};for(const r of ranks)counts[r]=(counts[r]||0)+1;
  const byCount=Object.entries(counts).map(([k,v])=>[parseInt(k),v]).sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
  const isFlush = suits.every(s=>s===suits[0]);
  const unique=[...new Set(ranks)];let isStraight=false;let top=0;for(let i=0;i<=unique.length-5;i++){const seq=unique.slice(i,i+5);if(seq[0]-seq[4]===4&&new Set(seq).size===5){isStraight=true;top=seq[0]}}
  if(!isStraight&&unique.includes(12)&&unique.includes(3)&&unique.includes(2)&&unique.includes(1)&&unique.includes(0)){isStraight=true;top=3}
  if(isFlush&&isStraight)return {name:'Straight Flush',tiebreakers:[top]};
  if(byCount[0][1]===4)return {name:'Four of a Kind',tiebreakers:[byCount[0][0],byCount[1][0]]};
  if(byCount[0][1]===3&&byCount[1]&&byCount[1][1]===2)return {name:'Full House',tiebreakers:[byCount[0][0],byCount[1][0]]};
  if(isFlush)return {name:'Flush',tiebreakers:ranks};
  if(isStraight)return {name:'Straight',tiebreakers:[top]};
  if(byCount[0][1]===3)return {name:'Three of a Kind',tiebreakers:[byCount[0][0],...(byCount.slice(1).map(x=>x[0]))]};
  if(byCount[0][1]===2&&byCount[1]&&byCount[1][1]===2){const high=Math.max(byCount[0][0],byCount[1][0]);const low=Math.min(byCount[0][0],byCount[1][0]);const kicker=byCount[2]?[byCount[2][0]]:[];return {name:'Two Pair',tiebreakers:[high,low,...kicker]}};
  if(byCount[0][1]===2)return {name:'Pair',tiebreakers:[byCount[0][0],...(byCount.slice(1).map(x=>x[0]))]};
  return {name:'High Card',tiebreakers:ranks};
}

function k_combinations(set,k){const res=[];function h(start,c){if(c.length===k){res.push(c.slice());return}for(let i=start;i<set.length;i++){c.push(set[i]);h(i+1,c);c.pop()}}h(0,[]);return res}

function compareEval(a,b){const va=rankValue(a.name);const vb=rankValue(b.name);if(va!==vb)return va>vb?1:-1;for(let i=0;i<Math.max(a.tiebreakers.length,b.tiebreakers.length);i++){const av=a.tiebreakers[i]||0;const bv=b.tiebreakers[i]||0;if(av!==bv)return av>bv?1:-1}return 0}

render();
