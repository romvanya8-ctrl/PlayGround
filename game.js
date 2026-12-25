(() => {
  'use strict'
  const $ = (selector) => document.querySelector(selector)
  const state = {
    playerHp: 42, playerMax: 42, enemyHp: 34, enemyMax: 34,
    potions: 2, orbs: 1, round: 1, busy: false, ended: false,
    uses: { flare: 8, pounce: 12, spark: 10, focus: 6 },
    xp: 64,
  }
  const moves = {
    flare: { name: 'Sunflare', power: 14, accuracy: .92, icon: '☼', message: 'Cindercub called down a warm Sunflare!' },
    pounce: { name: 'Quick Pounce', power: 9, accuracy: 1, icon: '➶', message: 'Cindercub sprang forward with Quick Pounce!' },
    spark: { name: 'Cinder Spark', power: 11, accuracy: .98, icon: 'ϟ', message: 'A bright Cinder Spark crackled through the meadow!' },
    focus: { name: 'Steady Focus', heal: 5, accuracy: 1, icon: '✧', message: 'Cindercub took a breath and found its focus.' },
  }
  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
  const setMessage = (html, icon = '✧') => {
    $('#battleMessage').innerHTML = html
    $('#messageIcon').textContent = icon
  }
  const showToast = (message) => {
    const toast = $('#toast')
    toast.textContent = message
    toast.classList.add('show')
    window.clearTimeout(showToast.timer)
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 1900)
  }
  function setHp(which, value) {
    const player = which === 'player'
    const key = player ? 'playerHp' : 'enemyHp'
    const max = player ? state.playerMax : state.enemyMax
    state[key] = clamp(value, 0, max)
    const percent = (state[key] / max) * 100
    const fill = $(`#${which}HpFill`)
    fill.style.width = `${percent}%`
    fill.classList.toggle('warning', percent <= 25)
    $(`#${which}HpText`).textContent = `${state[key]} / ${max}`
  }
  function refreshControls() {
    document.querySelectorAll('.move-card').forEach((button) => {
      const available = state.uses[button.dataset.move] > 0
      button.disabled = state.busy || state.ended || !available
      const count = button.querySelector('.move-uses')
      count.innerHTML = `${state.uses[button.dataset.move]}<span>/${button.dataset.move === 'flare' ? 8 : button.dataset.move === 'pounce' ? 12 : button.dataset.move === 'spark' ? 10 : 6}</span>`
    })
    $('#potionButton').disabled = state.busy || state.ended || state.potions <= 0 || state.playerHp === state.playerMax
    $('#captureButton').disabled = state.busy || state.ended || state.orbs <= 0
    $('#runButton').disabled = state.busy || state.ended
    $('#potionCount').textContent = `× ${state.potions}`
    $('#orbCount').textContent = `× ${state.orbs}`
  }
  const setTurn = (text) => { $('#turnIndicator').textContent = text }
  async function attackEnemy(moveId) {
    if (state.busy || state.ended || state.uses[moveId] <= 0) return
    state.busy = true
    refreshControls()
    const move = moves[moveId]
    state.uses[moveId] -= 1
    $('#playerCreature').classList.add('attack')
    $('#battleRound').textContent = `ENCOUNTER 01 · TURN ${String(state.round).padStart(2, '0')}`
    setTurn('YOUR MOVE')
    setMessage(move.message, move.icon)
    await wait(350)
    $('#playerCreature').classList.remove('attack')
    if (Math.random() > move.accuracy) {
      setMessage(`${move.name} missed! Mossprout rustled out of the way.`, '↝')
      showToast('The move missed')
    } else if (move.heal) {
      const before = state.playerHp
      setHp('player', state.playerHp + move.heal)
      const restored = state.playerHp - before
      setMessage(`Cindercub restored <strong>${restored} vitality</strong> with Steady Focus.`, '✧')
      showToast(`+${restored} vitality`)
    } else {
      $('#enemyCreature').classList.add('hit')
      await wait(180)
      $('#enemyCreature').classList.remove('hit')
      let damage = move.power + Math.floor(Math.random() * 4) - 1
      if (moveId === 'flare') damage = Math.round(damage * 1.2) // Ember has the advantage over Leaf.
      setHp('enemy', state.enemyHp - damage)
      setMessage(`<strong>${move.name}</strong> dealt ${damage} damage!`, '✦')
      showToast(`-${damage} vitality`)
    }
    if (state.enemyHp <= 0) {
      $('#enemyCreature').classList.add('faint')
      await wait(700)
      finish('win')
      return
    }
    await enemyTurn()
  }
  async function enemyTurn() {
    if (state.ended) return
    setTurn('WILD TURN')
    await wait(480)
    $('#enemyCreature').classList.add('attack')
    setMessage('Mossprout is gathering its leaf energy…', '❧')
    await wait(360)
    $('#enemyCreature').classList.remove('attack')
    $('#playerCreature').classList.add('hit')
    const damage = 5 + Math.floor(Math.random() * 5)
    setHp('player', state.playerHp - damage)
    await wait(410)
    $('#playerCreature').classList.remove('hit')
    setMessage(`Mossprout used <strong>Vine Tap</strong>. Cindercub took ${damage} damage.`, '❧')
    if (state.playerHp <= 0) {
      $('#playerCreature').classList.add('faint')
      await wait(650)
      finish('loss')
      return
    }
    state.round += 1
    state.busy = false
    setTurn('YOUR TURN')
    refreshControls()
  }
  function finish(result, detail) {
    state.ended = true
    state.busy = false
    refreshControls()
    const title = $('#resultTitle')
    const text = $('#resultText')
    const reward = $('.reward-line')
    if (result === 'win') {
      title.textContent = 'A new bond begins'
      text.textContent = 'Mossprout has been defeated. Cindercub gained field experience and the meadow is quiet again.'
      reward.innerHTML = '<span>FIELD RESEARCH</span><b>+ 120 XP</b>'
      state.xp = Math.min(100, state.xp + 24)
      $('#xpFill').style.width = `${state.xp}%`
      setMessage('Mossprout can battle no more. <strong>You won!</strong>', '✦')
    } else if (result === 'capture') {
      title.textContent = 'A wild bond begins'
      text.textContent = 'The Wild Orb settled softly in the grass. Mossprout is joining your field team.'
      reward.innerHTML = '<span>TEAM RECRUIT</span><b>MOSSprout · LEAF</b>'
      setMessage('<strong>Got it!</strong> Mossprout joined your team.', '◉')
    } else if (result === 'retreat') {
      title.textContent = 'A safe retreat'
      text.textContent = 'You made it back to the trail. Every good explorer knows when to regroup.'
      reward.innerHTML = '<span>FIELD NOTE</span><b>REGROUP &amp; RESTORE</b>'
      setMessage('You retreated safely from the wild encounter.', '↗')
    } else {
      title.textContent = 'Cindercub needs a rest'
      text.textContent = 'The wild encounter was a little too much this time. Your partner will be ready for another try.'
      reward.innerHTML = '<span>FIELD NOTE</span><b>TRY AGAIN, EXPLORER</b>'
      setMessage('Cindercub fainted. The encounter is over.', '♡')
    }
    $('#modal').hidden = false
    $('#againButton').focus()
  }
  async function usePotion() {
    if (state.busy || state.ended || !state.potions || state.playerHp === state.playerMax) return
    state.busy = true
    state.potions -= 1
    refreshControls()
    const before = state.playerHp
    setHp('player', state.playerHp + 12)
    const restored = state.playerHp - before
    setMessage(`You shared a <strong>Sunberry</strong>. Cindercub recovered ${restored} vitality.`, '✚')
    showToast(`+${restored} vitality`)
    await wait(450)
    await enemyTurn()
  }
  async function throwOrb() {
    if (state.busy || state.ended || !state.orbs) return
    state.busy = true
    state.orbs -= 1
    refreshControls()
    setTurn('WILD ORB')
    setMessage('The Wild Orb arcs through the sunlight…', '◉')
    await wait(600)
    const chance = state.enemyHp <= 11 ? .92 : state.enemyHp <= 20 ? .68 : .32
    if (Math.random() < chance) {
      $('#enemyCreature').classList.add('faint')
      showToast('Capture successful!')
      await wait(650)
      finish('capture')
    } else {
      $('#enemyCreature').classList.add('hit')
      await wait(350)
      $('#enemyCreature').classList.remove('hit')
      setMessage('Mossprout broke free! Weaken it before another capture.', '◉')
      showToast('Mossprout broke free')
      await enemyTurn()
    }
  }
  function retreat() {
    if (state.busy || state.ended) return
    finish('retreat')
  }
  function restart() {
    state.playerHp = state.playerMax
    state.enemyHp = state.enemyMax
    state.potions = 2
    state.orbs = 1
    state.round = 1
    state.busy = false
    state.ended = false
    state.uses = { flare: 8, pounce: 12, spark: 10, focus: 6 }
    $('#playerCreature').classList.remove('faint', 'hit', 'attack')
    $('#enemyCreature').classList.remove('faint', 'hit', 'attack')
    setHp('player', state.playerHp)
    setHp('enemy', state.enemyHp)
    $('#battleRound').textContent = 'ENCOUNTER 01'
    $('#modal').hidden = true
    setTurn('YOUR TURN')
    setMessage('A wild <strong>Mossprout</strong> appeared!', '✧')
    refreshControls()
    $('.move-card').focus()
  }
  document.querySelectorAll('.move-card').forEach((button) => button.addEventListener('click', () => attackEnemy(button.dataset.move)))
  $('#potionButton').addEventListener('click', usePotion)
  $('#captureButton').addEventListener('click', throwOrb)
  $('#runButton').addEventListener('click', retreat)
  $('#againButton').addEventListener('click', restart)
  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input,textarea,select')) return
    if ($('#modal').hidden) {
      const key = Number(event.key)
      const keys = ['flare', 'pounce', 'spark', 'focus']
      if (key >= 1 && key <= 4) attackEnemy(keys[key - 1])
      else if (event.key.toLowerCase() === 'h') usePotion()
    } else if (event.key === 'Enter' || event.key.toLowerCase() === 'r') restart()
  })
  setHp('player', state.playerHp)
  setHp('enemy', state.enemyHp)
  refreshControls()

  // Atmospheric lighting: lightweight particles with no external assets.
  const canvas = $('#weatherCanvas')
  const context = canvas && canvas.getContext('2d')
  let particles = []
  function resizeWeather() {
    if (!canvas || !context) return
    const rect = canvas.getBoundingClientRect()
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(rect.width * scale))
    canvas.height = Math.max(1, Math.round(rect.height * scale))
    context.setTransform(scale, 0, 0, scale, 0, 0)
    const count = Math.max(18, Math.min(48, Math.round(rect.width / 24)))
    particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * rect.width,
      y: Math.random() * rect.height,
      r: .6 + Math.random() * 1.8,
      vx: -.08 + Math.random() * .18,
      vy: -.14 - Math.random() * .24,
      phase: Math.random() * Math.PI * 2,
      warm: i % 5 === 0,
    }))
  }
  function drawWeather(time = 0) {
    if (!canvas || !context) return
    const rect = canvas.getBoundingClientRect()
    context.clearRect(0, 0, rect.width, rect.height)
    for (const p of particles) {
      p.x += p.vx + Math.sin(time * .0005 + p.phase) * .08
      p.y += p.vy
      if (p.y < -8) { p.y = rect.height + 8; p.x = Math.random() * rect.width }
      if (p.x < -8) p.x = rect.width + 8
      if (p.x > rect.width + 8) p.x = -8
      context.beginPath()
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      context.fillStyle = p.warm ? 'rgba(255, 232, 166, .72)' : 'rgba(226, 249, 201, .48)' 
      context.shadowBlur = p.warm ? 8 : 4
      context.shadowColor = p.warm ? '#ffe4a0' : '#dff4bc'
      context.fill()
    }
    context.shadowBlur = 0
    window.requestAnimationFrame(drawWeather)
  }
  if (canvas) {
    resizeWeather()
    window.addEventListener('resize', resizeWeather)
    window.requestAnimationFrame(drawWeather)
  }
})()
