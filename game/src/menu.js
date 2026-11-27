// The DOM screens: title, mission board (cards built from the mission list with best scores and
// medals), controls, pause and the debrief. Buttons carry data-action names that the game wires
// to its own handlers.
import { MISSIONS, loadBest } from './missions.js';

const SCREENS = ['title', 'mission', 'controls', 'pause', 'debrief'];
const MEDAL_TEXT = { gold: '★ GOLD', silver: '★ SILVER', bronze: '★ BRONZE', none: '' };

export function createMenus(handlers) {
  const screens = Object.fromEntries(SCREENS.map((name) => [name, document.getElementById(`${name}-screen`)]));
  let current = null;
  let previous = null;

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'back') { show(previous ?? 'title'); return; }
    if (action === 'title') { show('title'); return; }
    if (action === 'controls') { previous = current; show('controls'); return; }
    if (action === 'missions') { buildCards(); show('mission'); handlers.board?.(); return; }
    if (action === 'fly') { handlers.fly?.(button.dataset.mission); return; }
    handlers[action]?.();
  });

  function show(name) {
    current = name;
    for (const [key, element] of Object.entries(screens)) element.hidden = key !== name;
  }

  function hide() {
    current = null;
    for (const element of Object.values(screens)) element.hidden = true;
  }

  function buildCards() {
    const best = loadBest();
    const holder = document.getElementById('mission-cards');
    holder.replaceChildren();
    for (const mission of MISSIONS.filter((m) => m.board !== false)) {
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset.action = 'fly';
      card.dataset.mission = mission.id;
      const record = best[mission.id];
      card.innerHTML = `
        <div class="card-top"><span class="badge" style="background:${mission.colour}">${mission.badge}</span>
          <div><h3></h3><p class="where"></p></div></div>
        <p class="brief"></p>
        <div class="facts"></div>
        <p class="best"></p>`;
      card.querySelector('h3').textContent = mission.title;
      card.querySelector('.where').textContent = mission.where;
      card.querySelector('.brief').textContent = mission.brief;
      const facts = card.querySelector('.facts');
      for (const fact of mission.facts) {
        const chip = document.createElement('span');
        chip.className = 'fact';
        chip.textContent = fact;
        facts.append(chip);
      }
      if (mission.warn) {
        const chip = document.createElement('span');
        chip.className = 'fact warn';
        chip.textContent = mission.warn;
        facts.append(chip);
      }
      card.querySelector('.best').textContent = record ? `Best ${record.score}  ${MEDAL_TEXT[record.medal] ?? ''}` : mission.medals ? `Gold at ${mission.medals[0]}` : 'Open sky';
      holder.append(card);
    }
  }

  function showDebrief(result) {
    document.getElementById('debrief-kicker').textContent = result.mission.title;
    document.getElementById('debrief-title').textContent = result.success ? result.reason : `Mission failed — ${result.reason}`;
    const medal = document.getElementById('debrief-medal');
    medal.className = `medal ${result.medal}`;
    medal.textContent = result.success ? `${MEDAL_TEXT[result.medal] || 'NO MEDAL'}${result.record ? '  ·  NEW BEST' : ''}` : 'NO MEDAL';
    const list = document.getElementById('debrief-stats');
    list.replaceChildren();
    for (const [term, value] of result.stats) {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = String(value);
      list.append(dt, dd);
    }
    show('debrief');
  }

  return { show, hide, showDebrief, buildCards, get current() { return current; } };
}
