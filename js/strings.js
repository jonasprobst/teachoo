// Every text shown to the player. To translate: add another object with the same keys
// and choose it in `pick()`. {name} parts are filled in by the app.
const en = {
  lang: 'en',
  'app.name': 'Lantern Night',
  'app.tagline': 'A climbing card game for you, a partner and two rivals',
  'seat.0': 'You', 'seat.1': 'Right', 'seat.2': 'Partner', 'seat.3': 'Left',
  'team.0': 'Us', 'team.1': 'Them',
  'level.easy': 'Easy', 'level.medium': 'Medium', 'level.hard': 'Hard', 'level.expert': 'Expert',
  'suit.0': 'Leaf', 'suit.1': 'Wave', 'suit.2': 'Flame', 'suit.3': 'Moon',
  'rank.11': 'J', 'rank.12': 'Q', 'rank.13': 'K', 'rank.14': 'A',
  'card.name': '{rank} of {suit}',
  'card.mahjong': 'Mah Jong', 'card.dog': 'Dog', 'card.phoenix': 'Phoenix', 'card.dragon': 'Dragon',
  'cards.left': '{n} cards', 'cards.left1': '1 card',

  'combo.dog': 'Dog', 'combo.single': 'Single {rank}', 'combo.pair': 'Pair of {rank}s',
  'combo.triple': 'Three {rank}s', 'combo.full': 'Full house, {rank}s', 'combo.stairs': 'Pairs up to {rank}',
  'combo.straight': 'Straight to {rank}', 'combo.bomb4': 'Bomb: four {rank}s', 'combo.bombs': 'Bomb: straight flush to {rank}',
  'combo.phoenixLed': 'Phoenix (1½)', 'combo.phoenixOver': 'Phoenix, just above {rank}',
  'group.dog': 'Dog', 'group.single': 'Singles', 'group.pair': 'Pairs', 'group.triple': 'Triples', 'group.full': 'Full houses',
  'group.stairs': 'Sequences of pairs', 'group.straight': 'Straights', 'group.bomb4': 'Bombs', 'group.bombs': 'Bombs',

  'home.continue': 'Continue game', 'home.new': 'New game', 'home.rules': 'Rules', 'home.settings': 'Settings',
  'home.players': 'Who is at the table?', 'home.leftOpp': 'Left opponent', 'home.rightOpp': 'Right opponent', 'home.partner': 'Your partner',
  'home.confirmNew': 'Start a new game? The one in progress will be lost.',
  'home.install': 'To install: use "Add to Home Screen" in your browser menu.',

  'btn.play': 'Play', 'btn.pass': 'Pass', 'btn.hint': 'Hint', 'btn.moves': 'Moves', 'btn.tichu': 'Tichu', 'btn.bomb': 'Bomb!',
  'btn.noBomb': 'No bomb', 'btn.ok': 'OK', 'btn.cancel': 'Cancel', 'btn.close': 'Close', 'btn.next': 'Next round', 'btn.push': 'Pass these cards',
  'btn.grandYes': 'Call Grand Tichu', 'btn.grandNo': 'No, deal the rest', 'btn.tichuYes': 'Call Tichu', 'btn.home': 'Menu',
  'btn.grandCall': 'Grand Tichu', 'btn.again': 'Play again', 'btn.menu': 'Main menu', 'btn.score': 'Score sheet',

  'status.thinking': '{who} is thinking…', 'status.yourLead': 'Your lead. Play any combination.', 'status.yourTurn': 'Your turn. Beat: {combo}',
  'status.nothing': 'Nothing in your hand beats this.', 'status.onlyBomb': 'Only a bomb beats this.', 'status.mustWish': 'You must play a card of the wished rank: {rank}.',
  'status.bomb': 'You can bomb this!', 'status.push': 'Choose one card for each player.', 'status.grand': 'Your first 8 cards. Will you go out first?',
  'status.out': 'You are out. Watch the others finish.', 'status.got': 'Cards passed to you',
'table.lead': '{who} to lead', 'table.wish': 'Wish: {rank}', 'table.pot': '{n} points in this trick',
  'table.grandWait': 'Everyone looks at their first 8 cards', 'table.pushWait': 'Cards are being passed',
  'act.pass': 'Passes', 'act.tichu': 'Tichu!', 'act.grand': 'Grand Tichu!', 'act.dogTo': 'Lead goes to {who}', 'act.take': 'Takes the trick',
  'act.gets': 'Gets the Dragon trick', 'act.out1': 'Out first', 'act.out2': 'Out second', 'act.out3': 'Out third',
  'badge.tichu': 'Tichu', 'badge.grand': 'Grand',

  'grand.title': 'Grand Tichu?', 'grand.text': 'Bet 200 points that you will be the first to play all your cards.',
  'tichu.title': 'Call Tichu?', 'tichu.text': 'Bet 100 points that you will be the first to play all your cards.',
  'push.for': 'For {who}', 'push.tap': 'Tap a card',
  'got.from': 'From {who}',
  'wish.title': 'Make a wish', 'wish.text': 'The next player who can play this rank must do so.', 'wish.none': 'No wish',
  'give.title': 'Give the trick away', 'give.text': 'You won with the Dragon. Who gets the {n} points?',
  'bomb.title': 'Which bomb?',
  'moves.title': 'Your legal plays ({n})', 'moves.none': 'You can only pass.', 'moves.tap': 'Tap one to select it.',
  'hint.pass': 'Hint: pass.', 'hint.play': 'Hint: {combo}', 'hint.grandYes': 'Hint: this hand is worth a Grand Tichu.', 'hint.grandNo': 'Hint: better not.',
  'hint.push': 'Hint: these three.', 'hint.wait': 'Hints work when it is your turn.', 'hint.bombYes': 'Hint: bomb it.', 'hint.bombNo': 'Hint: keep your bomb.',

  'round.title': 'Round {n}', 'round.double': 'Double victory!', 'round.cards': 'Cards', 'round.calls': 'Tichu calls', 'round.total': 'This round', 'round.score': 'Score',
  'round.order': 'Out in this order: {list}', 'round.last': 'Last: {who}', 'round.made': '{who}: {call} made', 'round.failed': '{who}: {call} failed',
  'game.won': 'You win!', 'game.lost': 'They win this time', 'game.after': 'After {n} rounds',
  'score.title': 'Score sheet', 'score.round': 'Round', 'score.none': 'No rounds finished yet. First team to 1000 wins.',

  'set.title': 'Settings', 'set.speed': 'Game speed', 'set.slow': 'Slow', 'set.normal': 'Normal', 'set.fast': 'Fast',
  'set.dim': 'Dim cards that cannot be played', 'set.autopass': 'Pass for me when nothing fits', 'set.bombWait': 'Time to bomb',
  'set.bomb2': '2 s', 'set.bomb4': '4 s', 'set.bomb0': 'Always ask', 'set.levels': 'Players', 'set.levelsNote': 'Changes apply at once, also in a running game.',

  'err.notYourTurn': 'It is not your turn.', 'err.tichuLate': 'You can only call Tichu before your first card.', 'err.notNow': 'Not now.',
  'err.pushThree': 'Choose three different cards.', 'err.notYourCard': 'That card is not in your hand.', 'err.mustLead': 'You are leading, so you must play.',
  'err.wish': 'The Mah Jong wish must be fulfilled.', 'err.dragonOpponent': 'The trick must go to an opponent.', 'err.noCombo': 'These cards are not a combination.',
  'err.bombLead': 'There is nothing to bomb.', 'err.dogLead': 'The Dog can only be led.', 'err.tooLow': 'Too low.', 'err.wrongType': 'You need the same kind of combination, or a bomb.',
  'err.badWish': 'You can wish for 2 to Ace.', 'err.storage': 'This browser does not allow saving. Your game will be lost when you close it.',

  'rules.title': 'Rules in short',
  'rules.html': `
<h3>Goal</h3>
<p>You and your partner play against the two others. Get rid of your cards early and win tricks with points in them. The first team to reach 1000 points wins.</p>
<h3>Start of a round</h3>
<p>You see 8 cards and may call <b>Grand Tichu</b>: 200 points if you go out first, minus 200 if not. Then you get 6 more. Everyone passes one card to each other player. Until you play your first card you may call <b>Tichu</b> for 100 points.</p>
<h3>Playing</h3>
<p>Whoever holds the Mah Jong leads. Play goes to the right. Beat the last play with a higher one of the same kind and the same number of cards, or pass. You may play again later even if you passed. When everyone else passes, the last player takes the trick and leads.</p>
<h3>Combinations</h3>
<ul>
<li><b>Single</b> card, <b>pair</b>, or <b>three</b> of a kind</li>
<li><b>Full house</b>: three and a pair. The three decides.</li>
<li><b>Sequence of pairs</b>: 5 5 6 6, any length</li>
<li><b>Straight</b>: five or more in a row, any suits</li>
</ul>
<h3>Bombs</h3>
<p>Four of a kind, or five or more in a row in one suit. A bomb beats everything except a bigger bomb, and may be played at any moment, even out of turn. More cards beat fewer, then the higher rank wins. You cannot bomb the Dog, or a lead that has not been played yet.</p>
<h3>Special cards</h3>
<ul>
<li><b>Mah Jong</b>: counts as 1. When you play it you may wish for a rank. The next player who can play that rank on their turn must do so. The wish stays until it is fulfilled.</li>
<li><b>Dog</b>: can only be led. It gives the lead to your partner.</li>
<li><b>Phoenix</b>: stands for any card from 2 to Ace in a combination, but never in a bomb. Alone it is half a rank above the card below it, or 1½ when led. It does not beat the Dragon. Minus 25 points.</li>
<li><b>Dragon</b>: the highest single card, 25 points. If it wins the trick you must give that trick to an opponent.</li>
</ul>
<h3>Scoring</h3>
<ul>
<li>Kings and 10s: 10 points. 5s: 5 points. Dragon: 25. Phoenix: minus 25.</li>
<li>The round ends when only one player has cards. Their hand goes to the opponents and their tricks to the player who went out first.</li>
<li>If both partners go out first and second they score 200 and no cards are counted.</li>
<li>If both teams pass 1000 in the same round, the higher score wins.</li>
</ul>`,
};

const pick = () => en;
const table = pick();

export function t(key, vars) {
  let s = table[key] ?? en[key] ?? key;
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
  return s;
}
export const has = (key) => key in table;
export const strings = en;
