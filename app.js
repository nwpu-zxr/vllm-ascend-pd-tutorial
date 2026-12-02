/* Browser-only teaching interactions. No inference or remote service calls. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const slides = [...document.querySelectorAll('.slide')];
  const source = window.PD_SOURCES.snippets;
  const esc = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let page = 0, currentCode = '', journeyStep = 0;
  const stageNav = $('stage-nav');
  const stages = [...new Set(slides.map(s => s.dataset.stage))];
  stages.forEach(stage => {
    const button = document.createElement('button');
    button.textContent = stage;
    button.dataset.stage = stage;
    button.addEventListener('click', () => go(slides.find(s => s.dataset.stage === stage).id));
    stageNav.append(button);
  });
  slides.forEach((slide, i) => {
    const button = document.createElement('button');
    button.innerHTML = `<small>${esc(slide.dataset.stage)} · ${String(i + 1).padStart(2,'0')}</small>${esc(slide.dataset.title)}`;
    button.addEventListener('click', () => { $('toc-dialog').close(); go(slide.id); });
    $('toc-list').append(button);
  });
  function renderPage() {
    const id = location.hash.slice(1);
    const found = slides.findIndex(s => s.id === id);
    page = found >= 0 ? found : 0;
    slides.forEach((s,i) => { s.hidden = i !== page; });
    [...stageNav.children].forEach(b => {
      const active = b.dataset.stage === slides[page].dataset.stage;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current','step'); else b.removeAttribute('aria-current');
    });
    $('page-label').textContent = slides[page].dataset.title;
    $('page-count').textContent = `${String(page + 1).padStart(2,'0')} / ${slides.length}`;
    $('page-progress').style.width = `${(page + 1) / slides.length * 100}%`;
    $('page-prev').disabled = page === 0;
    $('page-next').disabled = page === slides.length - 1;
    document.title = `${slides[page].dataset.title} · vLLM Ascend PD 分离入门`;
    window.scrollTo(0,0);
    requestAnimationFrame(() => window.scrollTo(0,0));
  }
  function go(id) {
    if (!slides.some(s => s.id === id)) return;
    if (location.hash === '#' + id) renderPage(); else location.hash = id;
  }
  $('page-prev').addEventListener('click', () => go(slides[Math.max(0,page-1)].id));
  $('page-next').addEventListener('click', () => go(slides[Math.min(slides.length-1,page+1)].id));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  window.addEventListener('hashchange', renderPage);
  window.addEventListener('load', () => window.scrollTo(0,0));
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(slides[Math.min(slides.length-1,page+1)].id); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(slides[Math.max(0,page-1)].id); }
  });
  $('toc-open').addEventListener('click', () => $('toc-dialog').showModal());
  $('toc-close').addEventListener('click', () => $('toc-dialog').close());

  function openCode(key) {
    const snippet = source[key];
    if (!snippet) return;
    currentCode = key;
    $('code-title').textContent = snippet.title;
    $('code-why').textContent = snippet.why;
    $('code-path').textContent = `${snippet.path} · L${snippet.start}–L${snippet.end}`;
    $('code-revision').textContent = `${snippet.repo} @ ${snippet.commit}`;
    $('code-link').href = snippet.url;
    $('code-copy').textContent = '复制片段';
    $('code-lines').innerHTML = snippet.code.split('\n').map((line,i) => {
      const trimmed = line.trim();
      const marked = !trimmed.startsWith('#') && /WAITING_FOR_REMOTE_KVS|finished_recving|finished_sending|delay_free_blocks|return count, True|request.status = RequestStatus.WAITING|num_computed_tokens = request.num_tokens - 1|do_remote_decode|do_remote_prefill/.test(line);
      return `<div class="source-line${marked?' marked':''}"><span class="line-num">${snippet.start+i}</span><span class="line-code${trimmed.startsWith('#')?' comment':''}">${esc(line)||' '}</span></div>`;
    }).join('');
    $('code-lines').scrollTop = 0;
    $('code-lines').scrollLeft = 0;
    if (!$('code-dialog').open) $('code-dialog').showModal();
  }
  document.querySelectorAll('[data-code]').forEach(b => b.addEventListener('click', () => openCode(b.dataset.code)));
  window.addEventListener('pd-open-code', e => openCode(e.detail));
  $('code-close').addEventListener('click', () => $('code-dialog').close());
  $('code-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(source[currentCode].code);
      $('code-copy').textContent = '已复制';
    } catch {
      const area = document.createElement('textarea');
      area.value = source[currentCode].code;
      area.style.position = 'fixed'; area.style.opacity = '0';
      $('code-dialog').append(area); area.select();
      const copied = document.execCommand('copy'); area.remove();
      $('code-copy').textContent = copied ? '已复制' : '请选中代码手动复制';
    }
  });
  for (const dialog of [$('code-dialog'), $('toc-dialog')]) {
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  }
  const cards = [
    ['proxy','Proxy / 请求入口'],['route','Proxy / 元数据交接'],['budget','Scheduler / 调度循环'],['lookup','Scheduler / 外部命中'],
    ['matched','Connector / 外部前缀'],['allocate','Scheduler / 目标分配'],['wait','Scheduler / 等待状态'],
    ['meta','Connector / 传输任务'],['producer','P / 延迟释放'],['load','Worker / 远端读取'],
    ['complete','Scheduler / 完成反馈'],['ready','Scheduler / 恢复调度'],['tail','D / 尾 token'],
    ['free','Scheduler / 回收'],['push','进阶 / 逐层推送']
  ];
  cards.forEach(([key, category]) => {
    const snippet = source[key];
    const button = document.createElement('button'); button.className = 'source-card';
    button.innerHTML = `<span class="source-type">${esc(category)}</span><b>${esc(snippet.title)}</b><small>${esc(snippet.path.split('/').pop())} : ${snippet.start}–${snippet.end}</small>`;
    button.addEventListener('click', () => openCode(key)); $('code-map').append(button);
  });

  // Every step is a teaching snapshot, not a fabricated real trace.
  const steps = [
    {title:'Proxy 构造 Prefill 请求',phase:'请求入口',desc:'Proxy 为 P 设置 max_tokens=1 与 do_remote_decode=true。P 负责计算输入，后续生成将交给 D。',p:'WAITING',d:'尚未提交',pkv:'尚未分配',dkv:'尚未分配',code:'proxy',note:'Proxy 传递控制信息；KV 数据不经 Proxy 转发。',from:0,to:1,label:'Prefill 请求',kind:'control'},
    {title:'P Scheduler 安排本步 token',phase:'P · 调度',desc:'P 查询本地前缀、检查 token 预算与可用 block，构造 SchedulerOutput。长 prompt 可以分多步计算。',p:'RUNNING',d:'尚未提交',pkv:'已分配 · 正在填充',dkv:'尚未分配',code:'budget',note:'RUNNING 表示已纳入运行队列，不代表整个 prompt 都算完。',from:1,to:2,label:'SchedulerOutput / 前向',kind:'control'},
    {title:'P 完成计算，但保留 KV',phase:'P · 请求结束',desc:'P 达到输出长度限制。request_finished 记录延迟释放，并返回源 block、engine、host、port 等转移参数。',p:'FINISHED_LENGTH_CAPPED',d:'尚未提交',pkv:'可读 · 暂留',dkv:'尚未分配',code:'producer',note:'请求已结束，但源内存仍可能被 D 读取。',from:2,to:1,label:'模型输出 / request_finished',kind:'lifetime'},
    {title:'Proxy 把转移参数交给 D',phase:'元数据交接',desc:'Proxy 收到 P 的响应，把 kv_transfer_params 放入 D 请求。D 接收原始 prompt，无需重新执行整个 Prefill。',p:'已结束 · 等待释放',d:'WAITING',pkv:'暂留',dkv:'尚未分配',code:'route',note:'do_remote_prefill 表示从 D 视角，前缀计算已由远端完成。',from:0,to:3,label:'原始 prompt + 转移参数',kind:'control'},
    {title:'D 查询可加载的远端前缀',phase:'D · 匹配',desc:'Scheduler 先查询本地命中，再调用 get_num_new_matched_tokens。Connector 返回外部 token 数，以及需要异步加载的标志。',p:'已结束 · 等待释放',d:'WAITING',pkv:'暂留',dkv:'尚未分配',code:'matched',note:'这是“可以从远端取得”的声明，不是“已经读到”的完成信号。',from:3,to:3,label:'external tokens + async=True',kind:'control'},
    {title:'D 分配目标块，进入等待',phase:'D · 分配与阻塞',desc:'allocate_slots 为外部 KV 准备本地槽位。该请求本步 num_new_tokens=0，状态变为 WAITING_FOR_REMOTE_KVS。',p:'已结束 · 等待释放',d:'WAITING_FOR_REMOTE_KVS',pkv:'暂留',dkv:'已分配 · 尚未就绪',code:'wait',note:'num_computed_tokens 可能已记录预期前缀；等待状态仍阻止请求执行。',from:3,to:3,label:'分配 blocks / 停放请求',kind:'lifetime'},
    {title:'传输元数据送到 Worker',phase:'D · 提交',desc:'Connector Scheduler 将本地目标块与远端源信息写入 connector metadata，随调度结果交给 Worker。',p:'已结束 · 等待释放',d:'WAITING_FOR_REMOTE_KVS',pkv:'被保护',dkv:'目标块已确定',code:'meta',note:'即使此请求本步不做前向计算，仍可安排它的 KV 传输工作。',from:3,to:4,label:'connector metadata',kind:'control'},
    {title:'D Worker 发起读取',phase:'数据通路',desc:'start_load_kv 根据元数据发起远端读取，将 P 的 KV 内容搬入 D 的目标块。实际数据方向是 P → D。',p:'已结束 · 等待释放',d:'WAITING_FOR_REMOTE_KVS',pkv:'读取中 · 不可回收',dkv:'写入中 · 不可消费',code:'load',note:'READ 由 D 发起；发起调用与传输完成是两个事件。',from:2,to:4,label:'KV payload：P HBM → D HBM',kind:'data'},
    {title:'接收完成，反馈到 D Scheduler',phase:'完成反馈',desc:'Worker 侧完成结果随 KVConnectorOutput 返回。Scheduler 将请求加入 finished_recving 集合，供后续调度检查。',p:'等待完成通知',d:'等待下一轮检查',pkv:'完成通知确认前仍保留',dkv:'读取完成 · 内容就绪',code:'complete',note:'多 rank 情况需要满足实现规定的完成聚合条件。',from:4,to:3,label:'finished_recving',kind:'control'},
    {title:'D 解除阻塞，再参与调度',phase:'D · 恢复',desc:'下一次检查发现接收完成，更新缓存状态并恢复 WAITING。此时才重新竞争本步的预算与资源。',p:'可并行处理释放反馈',d:'WAITING',pkv:'由 P 完成反馈控制',dkv:'可用于计算',code:'ready',note:'没有发生抢占的基础请求恢复 WAITING；不是直接跳到执行。',from:3,to:3,label:'REMOTE_KVS → WAITING',kind:'control'},
    {title:'P 处理完成通知并回收源块',phase:'P · 生命周期闭环',desc:'正常完成路径中，D 的接收确认传回 P，P 侧完成反馈最终允许 Scheduler 释放此前保留的源 block。',p:'结束并回收',d:'WAITING / RUNNING',pkv:'已释放',dkv:'保持有效',code:'complete',note:'P 的源块回收与 D 的恢复、继续计算可独立推进。',from:3,to:1,label:'完成通知 / finished_sending',kind:'lifetime'},
    {title:'D 计算尾 token，继续生成',phase:'D · 前向与采样',desc:'普通 GQA 的完整 prompt 命中路径回退一个 token。D 使用已加载前缀计算末尾位置，取得 logits，随后逐 token 生成。',p:'已结束',d:'RUNNING',pkv:'已释放',dkv:'被注意力读取并持续增长',code:'tail',note:'示例 prompt 长度 10：加载后从位置 9 重新计算，不是再算全部 10 个 token。',from:3,to:4,label:'前向 / 采样 / 下一轮调度',kind:'control'},
    {title:'D 输出结束，回收本地资源',phase:'请求完成',desc:'D 达到停止条件，将结果经 Proxy 返回。Scheduler 和 connector 按本地请求与在途操作的生命周期完成清理。',p:'已结束',d:'FINISHED',pkv:'已释放',dkv:'请求释放；缓存复用依策略',code:'free',note:'请求释放引用后，满足前缀缓存条件的块仍可保留以供复用。',from:4,to:0,label:'生成结果 / 完成',kind:'lifetime'}
  ];
  steps.forEach((step,i) => {
    const b = document.createElement('button'); b.setAttribute('aria-label',`第 ${i+1} 步：${step.title}`);
    b.title = step.title;
    b.addEventListener('click', () => {journeyStep=i; renderJourney();}); $('journey-dots').append(b);
  });
  function renderJourney() {
    const s = steps[journeyStep];
    $('step-phase').textContent = s.phase;
    $('step-title').textContent = s.title;
    $('step-desc').textContent = s.desc;
    $('state-p').textContent = s.p; $('state-d').textContent = s.d;
    $('state-pkv').textContent = s.pkv; $('state-dkv').textContent = s.dkv;
    $('step-note').textContent = s.note;
    $('journey-count').textContent = `${journeyStep+1} / ${steps.length}`;
    $('journey-prev').disabled = journeyStep===0;
    $('journey-next').disabled = journeyStep===steps.length-1;
    [...$('journey-dots').children].forEach((b,i) => {
      b.classList.toggle('active',i===journeyStep); b.classList.toggle('seen',i<journeyStep);
      b.setAttribute('aria-pressed',String(i===journeyStep));
    });
    const color = {control:'#246dd3',data:'#008473',lifetime:'#a2630c'};
    let svg = '<defs>' + Object.entries(color).map(([k,c])=>`<marker id="arrow-${k}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="${c}"/></marker>`).join('')+'</defs>';
    for(let i=0;i<5;i++) svg += `<rect x="${i*180+8}" y="10" width="164" height="335" rx="8" fill="${i===s.from||i===s.to?'#f0f5fc':'#fafbfd'}"/><line x1="${i*180+90}" y1="20" x2="${i*180+90}" y2="333" stroke="#c9d6e5" stroke-dasharray="5 6"/>`;
    const start=Math.max(0,journeyStep-3);
    for(let i=start;i<=journeyStep;i++) {
      const item=steps[i], y=58+(i-start)*78, x1=item.from*180+90, x2=item.to*180+90;
      const active=i===journeyStep, c=color[item.kind];
      svg += `<g opacity="${active?1:.32}">`;
      if(x1===x2) {
        svg += `<path d="M${x1} ${y} h52 v26 h-52" fill="none" stroke="${c}" stroke-width="${active?3:2}" marker-end="url(#arrow-${item.kind})"/>`;
        const labelX=Math.min(x1+5,680);
        svg += `<text x="${labelX}" y="${y-12}" font-size="14" fill="${c}" font-family="Segoe UI,Microsoft YaHei,sans-serif">${esc(item.label)}</text>`;
      } else {
        svg += `<line x1="${x1}" x2="${x2}" y1="${y+10}" y2="${y+10}" stroke="${c}" stroke-width="${active?3:2}" marker-end="url(#arrow-${item.kind})"/><text x="${(x1+x2)/2}" y="${y-6}" text-anchor="middle" font-size="14" fill="${c}" font-family="Segoe UI,Microsoft YaHei,sans-serif">${esc(item.label)}</text>`;
      }
      svg += '</g>';
    }
    $('journey-svg').innerHTML=svg;
    $('journey-svg').setAttribute('aria-label',`步骤 ${journeyStep+1}：${s.title}。${s.label}`);
  }
  $('journey-prev').addEventListener('click',()=>{journeyStep=Math.max(0,journeyStep-1);renderJourney();});
  $('journey-next').addEventListener('click',()=>{journeyStep=Math.min(steps.length-1,journeyStep+1);renderJourney();});
  $('journey-reset').addEventListener('click',()=>{journeyStep=0;renderJourney();});
  $('step-code').addEventListener('click',()=>openCode(steps[journeyStep].code));

  // A deliberately bounded model of token-budget allocation; not production scheduling.
  let requests, tick;
  function resetSchedule() {
    tick=0;
    requests=[
      {id:'R1',kind:'Decode',computed:6,total:7,outputs:1,max:4,status:'RUNNING',grant:0},
      {id:'R2',kind:'Prefill',computed:0,total:8,outputs:0,max:3,status:'WAITING',grant:0},
      {id:'R3',kind:'PD 请求',computed:10,total:10,outputs:0,max:3,status:'REMOTE_KVS',grant:0}
    ];
    $('schedule-result').textContent='R1 已有 1 个输出 token；R2 等待处理 8 个 prompt token；R3 的 10-token 前缀还在传输。';
    renderSchedule();
  }
  function renderSchedule() {
    $('requests').innerHTML=requests.map(r=>`<tr><td><b>${r.id}</b><small>${r.kind}</small></td><td><span class="status ${r.status==='REMOTE_KVS'?'wait':r.status==='FINISHED'?'done':''}">${r.status==='REMOTE_KVS'?'等待远端 KV':r.status}</span></td><td>${r.computed} / ${r.total}${r.status==='REMOTE_KVS'?'<small>计数已更新，内容尚未就绪</small>':''}</td><td>${r.grant>0?`<b>+${r.grant}</b>`:'—'}</td></tr>`).join('');
    $('receive-kv').disabled=requests[2].status!=='REMOTE_KVS';
    $('schedule-step').disabled=requests.every(r=>r.status==='FINISHED');
  }
  $('schedule-step').addEventListener('click',()=>{
    tick++;
    const budget=Number($('budget').value); let remaining=budget; const messages=[];
    for(const r of requests) {
      r.grant=0;
      if(r.status==='REMOTE_KVS'||r.status==='FINISHED') continue;
      const n=Math.min(Math.max(0,r.total-r.computed),remaining);
      if(!n) continue;
      r.grant=n;r.computed+=n;remaining-=n;r.status='RUNNING';
      messages.push(`${r.id} 计算 ${n}`);
      if(r.computed===r.total) {
        r.outputs++;
        if(r.outputs>=r.max) r.status='FINISHED'; else r.total++;
      }
    }
    $('schedule-result').textContent=`第 ${tick} 轮：${messages.length?messages.join('；'):'没有可运行请求'}。使用 ${budget-remaining}/${budget} token 预算。${requests[2].status==='REMOTE_KVS'?'R3 仍被 KV 就绪条件阻塞。':''}`;
    renderSchedule();
  });
  $('receive-kv').addEventListener('click',()=>{
    requests[2].computed=9;requests[2].status='WAITING';
    $('schedule-result').textContent='接收反馈与解除阻塞检查完成，R3 回到 WAITING。完整 prompt 命中后回退到位置 9，等待预算安排一次尾 token 计算。';
    renderSchedule();
  });
  $('schedule-reset').addEventListener('click',resetSchedule);

  function renderBlocks(rebuild=false) {
    const length=Number($('prompt-length').value), size=Number($('block-size').value);
    const count=Math.ceil(length/size);
    // Keep at least one uncached token; full-hit semantics belong in the handoff chapter.
    const maxCached=Math.floor((length-1)/size);
    if(rebuild) {
      const previous=Number($('cached-blocks').value)||0;
      $('cached-blocks').innerHTML=Array.from({length:maxCached+1},(_,i)=>`<option value="${i}">${i} 个完整块</option>`).join('');
      $('cached-blocks').value=String(Math.min(previous,maxCached));
    }
    const cached=Number($('cached-blocks').value)||0;
    $('prompt-value').textContent=String(length);
    const pIds=[7,12,3,18,6,22],dIds=[2,9,5,14,1,16];
    $('block-map').innerHTML=Array.from({length:count},(_,i)=>{
      const start=i*size,end=Math.min(length,(i+1)*size),hit=i<cached;
      return `<div class="block-row"><span class="token-range">[${start}, ${end})${end-start<size?'<small> · 尾块</small>':''}</span><div class="block-box">block ${pIds[i]}</div><div class="map-action ${hit?'cached':''}">${hit?'命中 · 跳过读取':'远端读取'}${hit?'':'<div class="map-arrow"></div>'}</div><div class="block-box target ${hit?'cached':''}">block ${dIds[i]}</div></div>`;
    }).join('');
    $('map-summary').textContent=`${length} 个 token，${count} 个逻辑块；D 本地命中 ${cached*size} 个 token，仍需接收 ${length-cached*size} 个 token 的 KV。块号为示意值。`;
  }
  $('prompt-length').addEventListener('input',()=>renderBlocks(true));
  $('block-size').addEventListener('change',()=>renderBlocks(true));
  $('cached-blocks').addEventListener('change',()=>renderBlocks(false));
  renderPage();renderJourney();resetSchedule();renderBlocks(true);
})();
