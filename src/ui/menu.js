import { previewRoute } from './route.js'
import { cars, events, tracks, upgrades, spec, level, requirement } from '../game/profile.js'
import {
  tool,
  icon,
  logo,
  btn,
  field,
  ids,
  modes,
  skies,
  trackName,
  pad,
  loop,
  goal,
  money,
  best,
} from './common.js'

function header(p, page) {
  const links = { home: 'Spielen', career: 'Karriere', garage: 'Garage', dealer: 'Händler' }
  return `<header>
    ${btn('home', logo, 'brand', 'aria-label="APEX Start"')}
    <nav>${Object.entries(links)
      .map(([id, name]) => btn(id, name, page === id ? 'active' : ''))
      .join('')}</nav>
    <div class="status">
      <div class="level" title="${p.xp} XP">Level ${level(p)}<i><b style="width:${level(p) === 25 ? 100 : (p.xp % 400) / 4}%"></b></i></div>
      <span class="credits"><b>CR</b> ${p.cash.toLocaleString('de-DE')}</span>
      ${tool('settings', 'Settings', 'Einstellungen')}
    </div>
  </header>`
}

function home(e) {
  const i = ids.indexOf(e.mode)
  const detail = loop(e.mode) ? e.laps + (e.laps === 1 ? ' Runde' : ' Runden') : goal(e)
  return `<section class="home">
    <article class="feature">
      <div class="eyebrow">Schnelles Rennen</div>
      <h1>${modes[e.mode]}</h1>
      <div class="meta"><span>${icon('MapPin')}${trackName(e.trackId)}</span>
        <span>${icon(loop(e.mode) ? 'RotateCw' : e.mode)}${detail}</span>
        <span>${icon(e.weather)}${skies[e.weather]}</span></div>
      <div class="row">${btn('start', 'Rennen starten ' + icon('ChevronsRight'), 'primary')}
        ${btn('setup', icon('SlidersHorizontal') + ' Anpassen', 'secondary')}</div>
    </article>
    <section class="modes">
      <div class="rail"><strong>Spielmodus</strong><div class="line"></div>
        <span>${pad(i + 1)} <small>/ 08</small></span>${tool('prev', 'ChevronLeft', 'Voriger Modus')}${tool('next', 'ChevronRight', 'Nächster Modus')}</div>
      <div class="tiles">${ids
        .map((mode, n) =>
          btn(
            'mode:' + mode,
            `<img alt="" src="./mode${n}.webp"><span>${icon(mode)}${modes[mode]}</span>`,
            'tile' + (i === n ? ' current' : ''),
            `aria-pressed="${i === n}"`,
          ),
        )
        .join('')}</div>
    </section>
  </section>`
}

export const cups = [...new Set(events.map((e) => e.championship))]
function career(p, cup) {
  const list = events.filter((e) => e.championship === cup)
  const wins = events.filter((e) => p.records[e.id]?.won).length
  return `<section class="page career">
    <div class="eyebrow">Karriere · ${wins} / 50 Siege</div>
    <h2>${cup}</h2>
    <div class="tabs">${cups.map((c, i) => btn('cup:' + i, c, c === cup ? 'selected' : '')).join('')}</div>
    <div class="events">${list
      .map((e) => {
        const lock = requirement(p, e),
          record = p.records[e.id]
        return btn(
          'event:' + e.id,
          `<div class="poster"><img alt="" src="./mode${ids.indexOf(e.mode)}.webp">${icon(lock ? 'LockKeyhole' : record?.won ? 'Check' : e.boss ? 'elimination' : e.mode)}</div>
        <div><strong>${e.boss ? 'Boss · ' : ''}${e.name}</strong>
        <small>${modes[e.mode]} · ${trackName(e.trackId)} · ${skies[e.weather]}${loop(e.mode) ? ' · ' + e.laps + ' Rd.' : ''}</small>
        <small>${lock || goal(e) + ' · ' + money(e.prize) + (record ? ' · Bestwert ' + best(e.mode, record) : '')}</small></div>${icon('ChevronRight')}`,
          'event' + (record?.won ? ' won' : '') + (e.boss ? ' boss' : ''),
          lock ? 'disabled' : '',
        )
      })
      .join('')}</div></section>`
}

function garage(p, dealer, id, tab) {
  const c = spec(p, id),
    owned = p.owned[id]
  const available = dealer ? cars : cars.filter((car) => p.owned[car.id])
  const index = available.findIndex((car) => car.id === id)
  const price = owned
    ? p.carId === id
      ? 'Aktiv'
      : 'Auswählen'
    : c.level > level(p)
      ? 'Ab Level ' + c.level
      : 'Kaufen · ' + money(c.price)
  const blocked = p.carId === id || (!owned && (p.cash < c.price || c.level > level(p)))
  return `<section class="page showroom">
    <article class="panel">
      <div class="eyebrow">${dealer ? 'Fahrzeughändler' : 'Garage'} · ${pad(index + 1)} / ${pad(available.length)}</div>
      <h2>${c.name}</h2>
      <div class="stats"><b>${c.class} ${c.rating}</b><span>${c.drive}</span><span>${c.power} kW</span><span>${Math.round(3.6 * c.topSpeed)} km/h</span><span>${c.mass} kg</span></div>
      <div class="row picker">${tool('car:-1', 'ChevronLeft', 'Vorheriges Fahrzeug')}
      ${field('<span class="sr-only">Modell</span>', 'model', Object.fromEntries(available.map((a) => [a.id, a.name])), id)}
      ${tool('car:1', 'ChevronRight', 'Nächstes Fahrzeug')}</div>
      ${dealer || id !== p.carId ? btn('buy', price, 'primary', blocked ? 'disabled' : '') : ''}
      ${
        dealer
          ? `<p>${owned ? 'In deiner Garage.' : c.level > level(p) ? 'Sammle XP in der Karriere, um dieses Modell freizuschalten.' : 'Verdiene Credits in der Karriere.'}</p>${btn('garage', icon('Wrench') + ' Garage', 'secondary')}`
          : `<div class="tabs">${btn('tab:tuning', 'Leistung', tab === 'tuning' ? 'selected' : '')}${btn('tab:style', 'Design', tab === 'style' ? 'selected' : '')}</div>
        ${
          tab === 'tuning'
            ? upgrades
                .map((u) => {
                  const n = owned.upgrades[u.key],
                    cost = u.prices[n]
                  return btn(
                    'upgrade:' + u.key,
                    `${u.name} <small>${n}/${u.prices.length}</small><b>${cost ? money(cost) : 'MAX'}</b>`,
                    'part',
                    !cost || cost > p.cash || id !== p.carId ? 'disabled' : '',
                  )
                })
                .join('')
            : `<label>Lackierung<input type="color" id="color" value="${c.color}"></label>
          ${field('Felgen', 'rims', ['Serie', 'Bronze', 'Chrom'], c.rims)}
          ${field('Spoiler', 'spoiler', ['Serie', 'Sport', 'GT'], c.spoiler)}`
        }`
      }
    </article>
  </section>`
}

export function menu(p, ui) {
  const { page, quick, cup, model, tab } = ui
  return (
    header(p, page) +
    (page === 'home'
      ? home(quick)
      : page === 'career'
        ? career(p, cup)
        : garage(p, page === 'dealer', model, tab))
  )
}
export function popup(title, body) {
  return `<div class="dialog-title"><h2>${title}</h2>${tool('close', 'X', 'Schließen')}</div>${body}`
}
export function setup(p, e) {
  const id = ['quick', e.mode, e.trackId, e.weather, e.laps].join('-')
  return popup(
    modes[e.mode],
    `
    ${previewRoute(e)}
    ${field('Strecke', 'trackId', Object.fromEntries(tracks.map((t) => [t.id, t.name])), e.trackId)}
    ${field('Bedingungen', 'weather', skies, e.weather)}
    ${loop(e.mode) ? field('Runden', 'laps', { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }, e.laps) : ''}
    ${field('Fahrzeug', 'activeCar', Object.fromEntries(cars.filter((c) => p.owned[c.id]).map((c) => [c.id, c.name])), p.carId)}
    <p>${goal(e)}${e.mode === 'free' ? '' : ' · Persönlicher Rekord ' + best(e.mode, p.records[id])}</p>
    ${btn('close', 'Übernehmen ' + icon('Check'), 'primary')}`,
  )
}
export const instructions = `<div class="instructions">
  <b>Tastatur</b><p>WASD oder Pfeile zum Fahren, Leertaste für die Handbremse, Shift für Nitro. C wechselt die Kamera, R setzt den Wagen zurück, Esc pausiert.</p>
  <b>Controller</b><p>Linker Stick zum Lenken, RT Gas, LT Bremse, A Nitro, B Handbremse, X Kamera, Y zurücksetzen, Start pausieren.</p>
  <b>Touch</b><p>Pfeile links zum Lenken, rechts Gas und Bremse. Blitz für Gas mit Nitro, Handbremse zum Driften. Beim Sprung Gas lösen und die Neigung mit Gas und Bremse korrigieren.</p></div>`
export function settings(p) {
  const s = p.settings
  const range = (name, key, min, max) =>
    `<label>${name} <input type="range" min="${min}" max="${max}" step="0.05" id="${key}" value="${s[key]}"></label>`
  return popup(
    'Einstellungen',
    `
    ${field('Gegner', 'difficulty', { easy: 'Einfach', normal: 'Normal', hard: 'Schwer' }, s.difficulty)}
    ${field('Automatisches Gas', 'autoGas', { true: 'Ein', false: 'Aus' }, s.autoGas)}
    ${field('Lenkhilfe', 'assist', { normal: 'Standard', sport: 'Reduziert' }, s.assist)}
    ${field('Touch-Tasten', 'touch', { auto: 'Automatisch', on: 'Ein', off: 'Aus' }, s.touch)}
    ${range('Lenkempfindlichkeit', 'sensitivity', 0.1, 2)}
    ${field('Auflösung', 'quality', { auto: 'Adaptiv', low: 'Niedrig', high: 'Hoch' }, s.quality)}
    ${range('Lautstärke', 'volume', 0, 1)}
    ${range('Musik', 'music', 0, 1)}
    <details><summary>Steuerung</summary>${instructions}</details>
    <div class="row">${btn('export', icon('Download') + ' Export', 'secondary')}${btn('import', icon('Upload') + ' Import', 'secondary')}</div>
    <input hidden type="file" id="file" accept=".json,application/json">
    <p>Spielstand und Einstellungen werden lokal gespeichert.</p>`,
  )
}
