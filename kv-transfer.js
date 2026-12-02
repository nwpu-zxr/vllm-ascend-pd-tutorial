/* Minimal examples of the pinned connector's no-CP block mapping rules. */
(() => {
  'use strict';
  const input = document.getElementById('hybrid-tokens');
  const groups = [
    {name:'G0 · MLA + Indexer',layers:'L3,7,…,43 + MTP L45 · 12 MLA + 12 Indexer',kind:'attention'},
    {name:'G1 · circular tail',layers:'同一批 12 个 MLA 层的 tail cache',kind:'circular'},
    {name:'G2 · KDA',layers:'L0,4,8,…,40,44 · 12 层',kind:'mamba'},
    {name:'G3 · KDA',layers:'L1,5,9,…,37,41 · 11 层',kind:'mamba'},
    {name:'G4 · KDA',layers:'L2,6,10,…,38,42 · 11 层',kind:'mamba'}
  ];
  function render(){
    const n=Number(input.value),attentionBlocks=Math.ceil((n+3)/640);
    let next=1;
    const rows=groups.map(g=>({...g,ids:Array.from({length:g.kind==='attention'?attentionBlocks:g.kind==='circular'?1:4},()=>next++)}));
    document.getElementById('hybrid-groups').innerHTML=rows.map(g=>{
      const rule=g.kind==='attention'?`⌈(${n}+3) / 640⌉ = ${attentionBlocks} 块`:g.kind==='circular'?'1 块 · 每层内部 7 行':'1 正式 + 3 预留 = 4 块';
      const blocks=g.ids.map((id,i)=>{
        const scratch=g.kind==='mamba'?i>0:g.kind==='attention'&&i*640>=n;
        const cls=g.kind==='circular'?'ring':scratch?'scratch':'formal';
        const label=g.kind==='circular'?'7 行 ring':g.kind==='mamba'?(i?'预留 '+i:'正式状态'):(scratch?'lookahead':`${i*640}…${Math.min((i+1)*640,n)-1}`);
        return `<span class="hybrid-block ${cls}"><b>${id}</b><small>${label}</small></span>`;
      }).join('');
      return `<div class="hybrid-group"><div class="hybrid-group-name"><b>${g.name}</b><small>${g.layers}</small></div><div class="hybrid-blocks">${blocks}</div><div class="hybrid-count">${rule}</div></div>`;
    }).join('');
    const output=document.getElementById('hybrid-block-tuple');
    output.textContent=`group_blocks = (${rows.map(g=>'['+g.ids.join(', ')+']').join(', ')}) · 共 ${next-1} 个 ID`;
    output.dataset.example=JSON.stringify({n,lookahead:3,attentionBlockSize:640,mambaBlockSize:133120,ringCapacity:7,groups:rows.map(g=>g.ids)});
  }
  input.addEventListener('change',render);render();
})();
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const expand = (ids, scale) => ids.flatMap(b => Array.from({length:scale}, (_,i) => b*scale+i));
  const list = ids => '[' + ids.map(x => x===null?'∅':x).join(', ') + ']';
  const hex = n => '0x' + n.toString(16).toUpperCase();
  const attention = [
    {name:'K',pBase:0x100000,dBase:0x500000,pStride:512,dStride:512,bytes:512},
    {name:'V',pBase:0x200000,dBase:0x600000,pStride:512,dStride:512,bytes:512}
  ];
  const examples = {
    full:{p:[7,12,3],d:[9,5],scale:1,computed:4,blockSize:4,components:attention},
    mla:{p:[7,12,3],d:[9,5],scale:2,computed:4,blockSize:4,components:[{name:'MLA 共享页',pBase:0x100000,dBase:0x500000,pStride:320,dStride:320,bytes:256}]},
    swa:{p:[null,12,3],d:[9,5],full:[null,null,null,9,5],scale:1,remoteTokens:20,blockSize:4,components:attention},
    mamba:{p:[41,70,71],d:[84,95,96],sp:2,sd:2,components:[
      {name:'conv',pBase:0x100000,dBase:0x500000,pStride:128,dStride:128,bytes:96},
      {name:'recurrent',pBase:0x200000,dBase:0x600000,pStride:320,dStride:320,bytes:256}
    ]},
    circular:{p:[5],d:[9],scale:2,components:[{name:'完整 ring 页',pBase:0x300000,dBase:0x700000,pStride:192,dStride:192,bytes:128}]}
  };
  function render(resetComponent=false){
    const kind=$('kv-kind').value, x=examples[kind];
    if(resetComponent)$('kv-component').innerHTML=x.components.map((c,i)=>`<option value="${i}">${c.name}</option>`).join('');
    let p,d,rule,published;
    if(kind==='full'||kind==='mla'){
      const kernel=x.blockSize/x.scale,skip=Math.floor(x.computed/kernel);
      p=expand(x.p,x.scale).slice(skip);d=expand(x.d,x.scale);
      rule=`B=${x.blockSize}，scale=${x.scale}，kernel block size=${kernel}；D 已计算 ${x.computed} token。P ${list(x.p)} 展开后跳过 ${skip} 个 kernel block；D 待填 ${list(x.d)} 直接展开。`;
    }else if(kind==='swa'){
      const ds=x.full.length-x.d.length,ps=Math.max(0,Math.ceil(x.remoteTokens/x.blockSize)-x.p.length),start=Math.max(ds,ps);
      p=expand(x.p.slice(start-ps),x.scale);d=expand(x.d.slice(start-ds),x.scale);
      rule=`P 发布 ${list(x.p)}，起点 ${ps}；D 完整 ${list(x.full)}、待填 ${list(x.d)}，起点 ${ds}。共同起点为 ${start}，P 跳过首项 ∅ 后配对。`;
    }else if(kind==='mamba'){
      published=x.sp?x.p.slice(0,-x.sp):x.p.slice();p=[published.at(-1)];d=[x.d.at(-x.sd-1)];
      rule=`P ${list(x.p)} 去掉 ${x.sp} 个投机尾块，发布 ${list(published)}，取末项；D ${list(x.d)} 取倒数 ${x.sd+1} 项正式槽。`;
    }else{
      p=expand(x.p,x.scale);d=expand(x.d,x.scale);
      rule=`P/D 的 spec、并行配置、scale=${x.scale}、组件 shape/dtype/stride/payload 完全相同。P ${list(x.p)}、D ${list(x.d)} 各一个逻辑状态块，展开后一一配对整页。`;
    }
    const component=x.components[Number($('kv-component').value)];
    const descriptors=p.map((src,i)=>({src,dst:d[i],pAddress:component.pBase+src*component.pStride,dAddress:component.dBase+d[i]*component.dStride,bytes:component.bytes}));
    $('kv-example-rule').textContent=rule;
    $('kv-p-blocks').textContent=list(p);$('kv-d-blocks').textContent=list(d);
    $('kv-addresses').innerHTML=`<p>${component.name}：P base=${hex(component.pBase)}，D base=${hex(component.dBase)}；两侧 stride=${component.pStride} B，payload=${component.bytes} B。</p><table><thead><tr><th>P kernel ID → D kernel ID</th><th>P 源地址 → D 目标地址</th><th>长度</th></tr></thead><tbody>${descriptors.map(r=>`<tr><td>${r.src} → ${r.dst}</td><td><code>${hex(r.pAddress)} → ${hex(r.dAddress)}</code></td><td>${r.bytes} B</td></tr>`).join('')}</tbody></table>`;
    $('kv-addresses').dataset.example=JSON.stringify({kind,...x,published,pSelected:p,dSelected:d,component,descriptors});
  }
  $('kv-kind').addEventListener('change',()=>render(true));
  $('kv-component').addEventListener('change',()=>render());
  render(true);
})();

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stages = [
    {tokens:640, ids:[41,42,43,44], state:0, freed:[], text:'已完成 640 tokens：block 41 保存当前正式状态；42、43、44 为三个投机预留页。'},
    {tokens:1280, ids:[41,42,43,44,45], state:1, freed:[], text:'已完成下一段计算：正式状态推进到 block 42，投机槽为 43、44、45。旧 block 41 尚在表内，等待安全回收。'},
    {tokens:1280, ids:[null,42,43,44,45], state:1, freed:[41], text:'回收旧 block 41 的请求引用，并把逻辑槽 0 替换为 null_block；后续槽位保持原来的索引。'},
    {tokens:1920, ids:[null,null,43,44,45,46], state:2, freed:[41,42], text:'继续推进到 1920 tokens 并回收旧状态：前两个逻辑槽为 ∅，block 43 保存当前正式状态，44、45、46 为投机预留。'}
  ];
  function renderAlign() {
    const x = stages[Number($('align-stage').value)];
    $('align-blocks').innerHTML = x.ids.map((b,i) => {
      const cls = b===null?'invalid':i<x.state?'retiring':i===x.state?'formal':'scratch';
      const name = b===null?'旧引用已释放':i<x.state?'待回收旧状态':i===x.state?`正式状态 @${x.tokens}`:`投机预留 ${i-x.state}`;
      return `<div class="align-block ${cls}"><small>逻辑槽 ${i}</small><b>${b===null?'∅':`block ${b}`}</b><span>${name}</span></div>`;
    }).join('');
    $('align-explanation').textContent = x.text;
    const published = x.ids.slice(0,-3);
    $('align-transfer').textContent = `P 发布（去掉投机尾槽）[${published.map(b=>b===null?'∅':b).join(', ')}] → 取末项 block ${x.ids[x.state]} → 传 conv / recurrent`;
    $('align-blocks').dataset.example = JSON.stringify(x);
  }
  $('align-stage').addEventListener('change',renderAlign);
  renderAlign();

  const owners = [0,0,1,2,3,4];
  const rows = [
    ['main[0]','L3 · MLA','L3 · MLA',null,'L0 · KDA','L1 · KDA','L2 · KDA'],
    ['main[1]','L7 · MLA','L7 · MLA',null,'L4 · KDA','L5 · KDA','L6 · KDA'],
    ['main[10]','L43 · MLA','L43 · MLA',null,'L40 · KDA','L41 · KDA','L42 · KDA'],
    ['main[11]','L45 · MTP','L45 · MTP',null,'L44 · KDA',null,null],
    ['small[0]','L3 · Indexer','L3 · Indexer','L3 · tail',null,null,null],
    ['small[11]','L45 · Indexer','L45 · Indexer','L45 · tail',null,null,null],
  ];
  $('pool-rows').innerHTML = rows.map((row,index) => `${index===2||index===5?'<tr class="pool-ellipsis"><td colspan="7">⋮ 其余池按层序号对应</td></tr>':''}<tr><th>${row[0]}<small>${row[0].startsWith('main')?'640 KiB / 页':'40 KiB / 页'}</small></th>${row.slice(1).map((value,i)=>`<td class="pool-cell ${value?'group-'+owners[i]:'unused'}" data-group="${owners[i]}">${value?`${value}<small>物理块 b=${i+1}</small>`:'—'}</td>`).join('')}</tr>`).join('');
  function highlightGroup() {
    const selected = $('pool-group').value;
    document.querySelectorAll('.pool-cell').forEach(cell => cell.classList.toggle('dimmed',selected!=='all'&&cell.dataset.group!==selected));
  }
  $('pool-group').addEventListener('change',highlightGroup);
  const components = {
    conv:{shape:'[6, 3072]',dtype:'BF16',offset:0,length:36864},
    recurrent:{shape:'[8, 128, 128]',dtype:'FP32',offset:36864,length:524288}
  };
  function renderComponent() {
    const name = $('layout-component').value, x = components[name], stride = 655360;
    document.querySelectorAll('.state-page [data-component]').forEach(seg => seg.classList.toggle('selected',seg.dataset.component===name));
    $('stride-ruler').style.left = name==='conv'?'0':'9%';
    $('layout-measures').innerHTML = `<code>${name} ${x.shape} · ${x.dtype}：block_len = ${x.length.toLocaleString('en-US')} B</code><code>${name}_base = pool_base + ${x.offset.toLocaleString('en-US')} B；stride = ${stride.toLocaleString('en-US')} B</code><code>block b 地址 = ${name}_base + b × stride；同 TP 时复制该组件的 block_len 字节</code>`;
    $('layout-measures').dataset.example = JSON.stringify({name,...x,stride});
  }
  $('layout-component').addEventListener('change',renderComponent);
  highlightGroup();renderComponent();
})();
