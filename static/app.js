const $ = s => document.querySelector(s)
const form = $('#form')
const f = form.elements
const cams = { C1: '入口', C2: '转角', C3: '广场', C4: '出口' }
const timePresets = [
  ['', '不限'], ['08:00', '08:00'], ['10:00', '10:00'], ['12:00', '12:00'],
  ['14:00', '14:00'], ['14:30', '14:30'], ['15:00', '15:00'],
  ['15:30', '15:30'], ['16:00', '16:00'], ['17:00', '17:00'], ['18:00', '18:00'], ['20:00', '20:00']
]

let mode = '09', hits = [], box, anchor, bitmap, busy = false
let calYear = 2026, calMonth = 11

const msg = t => { $('#msg').textContent = t }
const count = n => {
  $('#count').textContent = `${n} 张`
  $('#top-count').textContent = `本机图库 · ${n} 张`
}

/* 自写确认弹窗（替代浏览器原生 confirm） */
function askConfirm(title, text) {
  return new Promise(resolve => {
    const dlg = $('#confirm-dialog')
    $('#confirm-title').textContent = title
    $('#confirm-body').textContent = text
    const done = val => {
      dlg.close()
      $('#confirm-ok').onclick = $('#confirm-cancel').onclick = null
      resolve(val)
    }
    $('#confirm-ok').onclick = () => done(true)
    $('#confirm-cancel').onclick = () => done(false)
    dlg.oncancel = () => done(false)
    dlg.showModal()
  })
}

/* 弹层统一关闭 */
function closeAllPopovers() {
  for (const [m, t] of [
    ['#camera-menu', '#camera-trigger'],
    ['#site-menu', '#site-trigger'],
    ['#date-popover', '#date-trigger'],
    ['#start-menu', '#start-trigger'],
    ['#end-menu', '#end-trigger'],
  ]) {
    const mel = $(m), tel = $(t)
    if (mel) mel.hidden = true
    if (tel) tel.setAttribute('aria-expanded', 'false')
  }
}
document.addEventListener('click', ev => {
  if (!ev.target.closest('.custom-pop')) closeAllPopovers()
})
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') closeAllPopovers()
})

/* 1) 自写点位下拉（camera & site） */
function buildCameraMenus() {
  const camOpts = [['', '全部点位'], ...Object.entries(cams).map(([k, v]) => [k, `${k} ${v}`])]
  $('#camera-menu').innerHTML = camOpts.map(([val, lbl]) =>
    `<button type="button" class="menu-opt" role="option" data-cam-val="${val}" aria-selected="${val === f.camera.value}"><span>${lbl}</span></button>`
  ).join('')
  $('#site-menu').innerHTML = Object.entries(cams).map(([k, v]) =>
    `<button type="button" class="menu-opt" role="option" data-site-val="${k}" aria-selected="${k === f.site.value}"><span>${k} ${v}</span></button>`
  ).join('')
}
function syncCameraUI() {
  const v = f.camera.value
  $('#camera-label').textContent = v ? `${v} ${cams[v]}` : '全部点位'
  $('#camera-menu').querySelectorAll('[data-cam-val]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.camVal === v)))
  const sv = f.site.value || 'C1'
  $('#site-label').textContent = `${sv} ${cams[sv]}`
  $('#site-menu').querySelectorAll('[data-site-val]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.siteVal === sv)))
}
$('#camera-trigger').onclick = ev => {
  ev.stopPropagation()
  const open = $('#camera-menu').hidden
  closeAllPopovers()
  if (open) { $('#camera-menu').hidden = false; $('#camera-trigger').setAttribute('aria-expanded', 'true') }
}
$('#camera-menu').onclick = ev => {
  const opt = ev.target.closest('[data-cam-val]')
  if (!opt) return
  f.camera.value = opt.dataset.camVal
  syncCameraUI(); closeAllPopovers()
}
$('#site-trigger').onclick = ev => {
  ev.stopPropagation()
  const open = $('#site-menu').hidden
  closeAllPopovers()
  if (open) { $('#site-menu').hidden = false; $('#site-trigger').setAttribute('aria-expanded', 'true') }
}
$('#site-menu').onclick = ev => {
  const opt = ev.target.closest('[data-site-val]')
  if (!opt) return
  f.site.value = opt.dataset.siteVal
  syncCameraUI(); closeAllPopovers()
}

/* 2) 自写日历选择器 */
function fmtIso(d) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}
function syncDateUI() {
  $('#date-label').textContent = f.date.value || '全部日期'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.date.value || '')
  if (m) { calYear = +m[1]; calMonth = +m[2] - 1 }
}
function renderCal() {
  $('#cal-month-label').textContent = `${calYear} 年 ${String(calMonth + 1).padStart(2, '0')} 月`
  const first = new Date(Date.UTC(calYear, calMonth, 1))
  const startOffset = (first.getUTCDay() + 6) % 7
  const startDate = new Date(Date.UTC(calYear, calMonth, 1 - startOffset))
  const cells = []
  for (let i = 0; i < 42; i++) {
    const cur = new Date(startDate.getTime() + i * 86400000)
    const iso = fmtIso(cur)
    const other = cur.getUTCMonth() !== calMonth ? ' other' : ''
    cells.push(`<button type="button" class="cal-day${other}" data-cal-iso="${iso}" aria-selected="${iso === f.date.value}">${cur.getUTCDate()}</button>`)
  }
  $('#cal-grid').innerHTML = cells.join('')
}
$('#date-trigger').onclick = ev => {
  ev.stopPropagation()
  const open = $('#date-popover').hidden
  closeAllPopovers()
  if (open) { syncDateUI(); renderCal(); $('#date-popover').hidden = false; $('#date-trigger').setAttribute('aria-expanded', 'true') }
}
$('#cal-prev-month').onclick = ev => { ev.stopPropagation(); calMonth -= 1; if (calMonth < 0) { calMonth = 11; calYear -= 1 } renderCal() }
$('#cal-next-month').onclick = ev => { ev.stopPropagation(); calMonth += 1; if (calMonth > 11) { calMonth = 0; calYear += 1 } renderCal() }
$('#cal-grid').onclick = ev => {
  const b = ev.target.closest('[data-cal-iso]')
  if (!b) return
  f.date.value = b.dataset.calIso
  syncDateUI(); closeAllPopovers()
}
$('#cal-clear').onclick = () => { f.date.value = ''; syncDateUI(); closeAllPopovers() }
$('#cal-demo-day').onclick = () => { f.date.value = '2026-12-18'; syncDateUI(); closeAllPopovers() }

/* 3) 自写时间段选择器 */
function buildTimeMenu(menuId, field, prefix, labelId) {
  const el = $(menuId)
  el.innerHTML = timePresets.map(([v, txt]) =>
    `<button type="button" class="menu-opt num" role="option" data-tval="${v}" aria-selected="${v === f[field].value}"><span>${txt}</span></button>`
  ).join('')
  el.onclick = ev => {
    const b = ev.target.closest('[data-tval]')
    if (!b) return
    f[field].value = b.dataset.tval
    $(labelId).textContent = `${prefix}：${b.dataset.tval || '不限'}`
    el.querySelectorAll('[data-tval]').forEach(o => o.setAttribute('aria-selected', String(o.dataset.tval === f[field].value)))
    closeAllPopovers()
  }
}
function syncTimeUI() {
  $('#start-label').textContent = `开始：${f.start.value || '不限'}`
  $('#end-label').textContent = `截止：${f.end.value || '不限'}`
  $('#start-menu').querySelectorAll('[data-tval]').forEach(o => o.setAttribute('aria-selected', String(o.dataset.tval === f.start.value)))
  $('#end-menu').querySelectorAll('[data-tval]').forEach(o => o.setAttribute('aria-selected', String(o.dataset.tval === f.end.value)))
}
$('#start-trigger').onclick = ev => {
  ev.stopPropagation()
  const open = $('#start-menu').hidden
  closeAllPopovers()
  if (open) { $('#start-menu').hidden = false; $('#start-trigger').setAttribute('aria-expanded', 'true') }
}
$('#end-trigger').onclick = ev => {
  ev.stopPropagation()
  const open = $('#end-menu').hidden
  closeAllPopovers()
  if (open) { $('#end-menu').hidden = false; $('#end-trigger').setAttribute('aria-expanded', 'true') }
}

/* 4) 自写相似度步进器与时间同步 */
function setSim(val) {
  const clamped = Math.max(0.4, Math.min(0.99, Math.round(val * 100) / 100))
  f.minimum.value = clamped.toFixed(2)
  $('#sim-val').textContent = clamped.toFixed(2)
}
$('#sim-dec').onclick = () => setSim(parseFloat(f.minimum.value) - 0.05)
$('#sim-inc').onclick = () => setSim(parseFloat(f.minimum.value) + 0.05)
$('#stamp-display').oninput = () => {
  const s = $('#stamp-display').value.trim().replace(' ', 'T')
  f.stamp.value = s.length === 16 ? s + ':00' : s
}

/* 快捷示范描述一键查询 */
document.querySelectorAll('[data-q]').forEach(btn => {
  btn.onclick = () => {
    $('#text-input').value = btn.dataset.q
    form.requestSubmit()
  }
})

/* Canvas 框选逻辑（供 #07 与导入使用） */
const canvas = $('canvas'), ctx = canvas.getContext('2d')
function draw() {
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  $('#actual').hidden = true
  if (!box) return
  const [x, y, r, b] = box
  ctx.strokeStyle = '#1F4FA3'; ctx.lineWidth = 3
  ctx.strokeRect(x * canvas.width, y * canvas.height, (r - x) * canvas.width, (b - y) * canvas.height)
}
function point(e) {
  const rect = canvas.getBoundingClientRect()
  return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height].map(n => Math.max(0, Math.min(1, n)))
}
function automatic() { return mode === 'add' && f.auto.checked }
function sourceMode() {
  f.approved.checked = false; f.file.value = ''; box = null; canvas.hidden = true; $('#actual').hidden = true
  $('#autoChoice').hidden = mode !== 'add'
  f.file.multiple = automatic()
  $('#file-btn-label').textContent = automatic() ? '选择本地授权图片（可多选）' : '选择本地授权图片'
  $('#instructions').textContent = automatic()
    ? '可多选同一时刻的非监控静态图。仅保留肩线以下衣着和物件，请核对提取结果。'
    : '拖动框选衣物或物件，每次只取一个目标，避开头脸和身份信息。'
  $('#approval').textContent = automatic()
    ? '已获授权，非监控、非 AI 生成，无个人身份信息'
    : '已获授权，非监控、非 AI 生成，选区无头脸或身份信息'
}
f.auto.onchange = sourceMode
f.file.onchange = async () => {
  if (automatic()) {
    f.approved.checked = false
    $('#file-btn-label').textContent = `已选 ${f.file.files.length} 张图片`
    return msg('已选 ' + f.file.files.length + ' 张，勾选授权确认后点击加入图库')
  }
  const file = f.file.files[0]
  f.approved.checked = false; box = null; canvas.hidden = true; $('#actual').hidden = true
  if (!file || file.size > 12582912) return msg('请选 12 MB 以内的 PNG 或 JPEG')
  try {
    bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 720 / bitmap.width, 300 / bitmap.height)
    canvas.width = bitmap.width * scale; canvas.height = bitmap.height * scale
    canvas.hidden = false; draw()
    $('#file-btn-label').textContent = file.name
    msg('拖动框选衣物或物件，核对右侧选区后再提交。')
  } catch { msg('无法读取图片') }
}
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); anchor = point(e); box = null; f.approved.checked = false; draw() }
canvas.onpointermove = e => {
  if (!anchor) return
  const [x, y] = point(e), [a, b] = anchor
  box = [Math.min(x, a), Math.min(y, b), Math.max(x, a), Math.max(y, b)]
  draw()
}
canvas.onpointercancel = () => { anchor = null; box = null; draw() }
canvas.onpointerup = () => {
  anchor = null
  if (!box) return
  const [x, y, r, b] = box, c = $('#actual'), w = (r - x) * bitmap.width, h = (b - y) * bitmap.height
  if (w < 16 || h < 16) { box = null; draw(); return msg('选区太小，请重新框选') }
  const scale = Math.min(1, 220 / w, 190 / h)
  c.width = w * scale; c.height = h * scale; c.hidden = false
  c.getContext('2d').drawImage(bitmap, x * bitmap.width, y * bitmap.height, w, h, 0, 0, c.width, c.height)
  msg('请核对右侧选区，仅这部分会进入离线模型。')
}

$('#clear').onclick = () => {
  for (const k of ['camera', 'date', 'start', 'end']) f[k].value = ''
  syncCameraUI(); syncDateUI(); syncTimeUI()
  msg('已清除筛选条件。')
  if (mode === '09') form.requestSubmit()
  else { hits = []; render() }
}

function switchMode(next) {
  if (busy) return
  mode = next; hits = []; render(); msg(''); sourceMode(); $('#crops').replaceChildren()
  $('#textline').hidden = mode !== '09'
  $('#pick').hidden = mode === '09'
  $('#clear').hidden = $('#filters').hidden = mode === 'add'
  $('#similar').hidden = mode !== '07'
  $('#ingest').hidden = mode !== 'add'
  $('#run').textContent = mode === 'add' ? '加入图库 →' : mode === '07' ? '查找相似 →' : '查询 →'
  $('#mode-pill').textContent = mode === 'add' ? '授权图片入库与自动裁片' : mode === '07' ? '跨点位外观轨迹' : '一句话语义查图'
  for (const [sel, name] of [['#words', '09'], ['#visual', '07'], ['#add', 'add']]) {
    $(sel).setAttribute('aria-pressed', String(mode === name))
    $(sel).classList.toggle('active', mode === name)
  }
  document.querySelectorAll('[data-mob-mode]').forEach(b => b.classList.toggle('active', b.dataset.mobMode === mode))
  f.approved.checked = false
}
$('#words').onclick = () => switchMode('09')
$('#visual').onclick = () => switchMode('07')
$('#add').onclick = () => switchMode('add')
document.querySelectorAll('[data-mob-mode]').forEach(b => b.onclick = () => switchMode(b.dataset.mobMode))

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'X-Desk': '1' }, body })
  if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || '请求未完成，请核对文件或参数')
  return path === '/export' ? res.blob() : res.json()
}
async function work(fn) {
  if (busy) return
  busy = true; $('#run').disabled = true
  try { await fn() } catch (e) { msg(e.message) } finally { busy = false; $('#run').disabled = false }
}

form.onsubmit = e => {
  e.preventDefault()
  work(async () => {
    const started = performance.now()
    const body = new FormData(form)
    body.set('mode', mode)
    if (automatic()) {
      if (!f.file.files.length || !f.approved.checked) return msg('请选择图片并勾选授权确认')
      const files = Array.from(f.file.files)
      const items = $('#crops'); items.replaceChildren()
      let skipped = 0, failed = 0
      for (const [i, file] of files.entries()) {
        body.set('file', file); msg(`正在提取 ${i + 1} / ${files.length}…`)
        try {
          const reply = await post('/auto', body)
          count(reply.count)
          if (!reply.ids.length) skipped++
          for (const id of reply.ids) {
            const entry = document.createElement('article')
            entry.className = 'hit-card'
            entry.innerHTML = `<div class="thumb-wrap"><img alt="实际入库裁片" src="/image/${id}"></div><button type="button" class="hit-btn">移除裁片</button>`
            entry.querySelector('button').onclick = () => work(async () => {
              count((await post('/remove', new URLSearchParams({ id }))).count); entry.remove()
            })
            items.append(entry)
          }
        } catch { failed++ }
      }
      f.approved.checked = false
      return msg(`完成 · 提取 ${items.childElementCount} 个无头脸裁片，${skipped} 张未检出，${failed} 张失败。`)
    } else if (mode === '09') {
      body.delete('file')
    } else {
      if (!box || !f.approved.checked) return msg('请拖动框选目标并勾选授权确认')
      body.set('box', box.join(','))
    }
    hits = []; render(); msg('正在离线检索…')
    if (mode === 'add') {
      const r = await post('/insert', body)
      count(r.count); msg('已入库，重复的同点同时裁片只保留一份')
      f.approved.checked = false
      return
    }
    const r = await post('/search', body)
    hits = r.hits; render()
    if (!hits.length) $('#heading').textContent = '暂无符合条件的候选图片'
    await Promise.all([...document.querySelectorAll('#grid img')].map(im => im.decode().catch(() => {})))
    msg(`${r.parsed} · 命中 ${r.hits.length} 张 · 离线耗时 ${Math.round(performance.now() - started)} ms`)
  })
}

function selected() {
  return hits.filter(h => $('#i' + h.id)?.checked)
}

function update() {
  const chosen = selected()
  $('#zip').disabled = !chosen.length
  $('#zip-label').textContent = chosen.length ? `导出图片包 · ${chosen.length}` : '导出图片'
  $('#toggle-all').hidden = !hits.length
  $('#toggle-all').textContent = chosen.length === hits.length && hits.length ? '取消全选' : '全选'
  hits.forEach(h => {
    const card = $('#c' + h.id)
    if (card) card.classList.toggle('checked', Boolean($('#i' + h.id)?.checked))
  })

  const el = $('#route')
  el.hidden = !chosen.length
  el.classList.toggle('textchart', mode === '09')
  if (mode === '09' && chosen.length) {
    const margin = 36, W = Math.max(360, el.clientWidth - 28)
    const sequence = [...chosen].sort((a, b) => a.stamp.localeCompare(b.stamp))
    const step = (W - 2 * margin) / Math.max(1, sequence.length)
    const compact = W < 480
    el.innerHTML = `<svg viewBox="0 0 ${W} 74" role="img" aria-label="所选候选的时间先后顺序">
      <path class="trace" d="M${margin} 36H${W - margin}" stroke="#94A3B8" pathLength="1" stroke-width="1.6"/>
      ${sequence.map((h, i) => `<g transform="translate(${margin + (i + .5) * step},36)" font-size="${compact ? 10 : 11.5}" text-anchor="middle" fill="#1E293B">
      <circle class="pin" r="5.5" stroke="#fff" stroke-width="2" fill="${i === 0 ? '#D97706' : '#1F4FA3'}"/>
      <text y="-13" font-weight="600">${compact ? `#${hits.indexOf(h) + 1} ${h.camera}` : `第 ${hits.indexOf(h) + 1} 名 · ${h.camera} ${cams[h.camera]}`}</text>
      <text y="22" fill="#64748B">${h.stamp.slice(11, 16)}</text></g>`).join('')}</svg>`
    return
  }
  if (el.hidden) return
  const pins = { C1: [64, 167], C2: [424, 166], C3: [186, 57], C4: [325, 138] }
  el.innerHTML = `<svg viewBox="0 0 490 220" aria-label="街区平面示意图">
    <rect width="490" height="220" fill="#eef3fa"/>
    <path d="M0 166H490 M185 0V220 M0 56H490 M325 0V220 M425 0V220" stroke="#fff" stroke-width="22"/>
    <path d="M20 13H122V36H20Z M215 80H292V140H215Z M354 75H395V140H354Z" fill="#dbe5f3"/>
    <polyline class="trace" pathLength="1" points="${chosen.map(h => pins[h.camera]).join(' ')}" stroke="#1F4FA3" fill="none" stroke-width="3" stroke-dasharray="6 3"/>
    ${Object.entries(pins).map(([c, [x, y]]) => `<circle class="pin" cx="${x}" cy="${y}" r="7" fill="#1F4FA3"/><text x="${x}" y="${y - 14}" font-size="13" text-anchor="middle" fill="#0F172A">${c} ${cams[c]}</text><text x="${x}" y="${y + 25}" font-size="12" text-anchor="middle" fill="#1F4FA3" font-weight="600">${chosen.flatMap((h, i) => h.camera === c ? [i + 1] : []).join('·')}</text>`).join('')}</svg>
    <div><strong>街区轨迹 · 按时间连点</strong><ol style="margin:8px 0 6px;padding-left:18px;font-size:12.5px;color:#334155">${chosen.map(h => `<li class="num">${h.stamp.replace('T', ' ')} · ${h.camera} ${cams[h.camera]}</li>`).join('')}</ol><small style="color:#64748B">取消勾选可排除候选，虚线仅表示时间先后顺序。</small></div>`
}

function render() {
  $('#heading').textContent = mode === '07' ? '按时间排列的外观候选' : '候选图片（按相似度排序）'
  $('#hit-badge').textContent = `${hits.length} 条`
  if (!hits.length) {
    $('#grid').innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5">
        <circle cx="11" cy="11" r="7"/><path d="M20 20L16.5 16.5" stroke-linecap="round"/>
      </svg>
      <span>暂无匹配结果，可调整中文描述或清除筛选条件</span>
    </div>`
    update()
    return
  }
  $('#grid').innerHTML = hits.map((h, i) => {
    const topScore = Math.max(0.01, hits[0]?.score || 0.2)
    const relPct = Math.max(14, Math.min(100, Math.round((h.score / topScore) * 92)))
    const barColor = i === 0 ? '#D97706' : '#1F4FA3'
    return `<article class="hit-card checked" id="c${h.id}">
      <div class="thumb-wrap">
        <img alt="外观候选 ${i + 1}" src="/image/${h.id}">
        <span class="rank-tag num">第 ${i + 1} 名</span>
      </div>
      <div class="hit-head">
        <label class="custom-check">
          <input type="checkbox" checked id="i${h.id}">
          <span class="check-box" aria-hidden="true"></span>
          <span class="hit-cam">${h.camera} ${cams[h.camera]}</span>
        </label>
        <span class="hit-time num">${h.stamp.slice(11, 16)}</span>
      </div>
      <div class="hit-time num">${h.stamp.slice(0, 10)} · ${h.stamp.slice(11, 19)}</div>
      <div class="score-row">
        <svg class="score-svg" viewBox="0 0 100 6" aria-hidden="true"><rect width="100" height="6" rx="3" fill="#F1F1F1"/><rect width="${relPct}" height="6" rx="3" fill="${barColor}"/></svg>
        <span class="num">${h.score.toFixed(3)}</span>
      </div>
      <button type="button" class="hit-btn" data-id="${h.id}">送人工复核 →</button>
    </article>`
  }).join('')
  update()
}

$('#toggle-all').onclick = () => {
  const allOn = selected().length === hits.length
  hits.forEach(h => { const cb = $('#i' + h.id); if (cb) cb.checked = !allOn })
  update()
}
$('#grid').onchange = update
$('#grid').onclick = async e => {
  const id = e.target.dataset.id
  if (!id || busy) return
  const ok = await askConfirm('送交人工复核', '将这张无头脸候选裁片、点位和时刻送至本机统一预警看板（3047）待值班人员复核？')
  if (!ok) return
  work(async () => msg('已送交人工复核 · 事件编号 ' + (await post('/review', new URLSearchParams({ id, mode }))).event))
}

$('#zip').onclick = () => work(async () => {
  const data = new URLSearchParams()
  for (const h of selected()) data.append('id', h.id)
  msg('正在离线打包 ZIP…')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(await post('/export', data))
  a.download = `候选-${mode}.zip`
  a.click()
  msg(`已导出 ${selected().length} 张候选图片打包文件`)
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
})

for (const [sel, library, label] of [['#reset', 'empty', '清空当前图库'], ['#demo', 'demo', '恢复内置示例图库']]) {
  $(sel).onclick = async () => {
    const ok = await askConfirm(label, '切换图库将移除本次导入的临时裁片，是否继续？')
    if (!ok) return
    work(async () => {
      count((await post('/library', new URLSearchParams({ library }))).count)
      $('#crops').replaceChildren(); hits = []; render(); msg('图库已切换')
    })
  }
}

buildCameraMenus()
buildTimeMenu('#start-menu', 'start', '开始', '#start-label')
buildTimeMenu('#end-menu', 'end', '截止', '#end-label')
syncCameraUI(); syncDateUI(); syncTimeUI()
count((await (await fetch('/count')).json()).count)
render()
