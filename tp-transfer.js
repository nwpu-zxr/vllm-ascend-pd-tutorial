/* Head and state slices in the pinned Mooncake Pull implementation; no CP. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const hex=x=>'0x'+x.toString(16).toUpperCase();
  const interval=(rank,tp)=>[rank*8/tp,(rank+1)*8/tp];
  function controls(prefix,reset){
    const [pt,dt]=$(prefix+'-direction').value.split('-').map(Number);
    if(reset){
      $(prefix+'-rank').innerHTML=Array.from({length:dt},(_,r)=>`<option value="${r}">${r}</option>`).join('');
      $(prefix+'-rank').value=String(dt===4?1:0);
    }
    const dr=Number($(prefix+'-rank').value),[ds,de]=interval(dr,dt);
    const peers=Array.from({length:pt},(_,pr)=>{
      const [ps,pe]=interval(pr,pt);return {pr,ps,pe,a:Math.max(ps,ds),b:Math.min(pe,de)};
    }).filter(x=>x.a<x.b);
    return {pt,dt,dr,ds,de,peers};
  }
  function addressTable(rows,headers){
    return `<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>`<td>${x}</td>`).join('')+'</tr>').join('')}</tbody></table>`;
  }
  function heads(start,end,a,b){
    return Array.from({length:end-start},(_,i)=>`<span class="tp-head ${start+i>=a&&start+i<b?'selected':''}">H${start+i}</span>`).join('');
  }
  const cells=[];
  for(let h=0;h<4;h++)for(let t=0;t<2;t++)cells.push({h,t});
  for(const layout of ['hnd','nhd']){
    const ordered=layout==='hnd'?cells:[...cells].sort((a,b)=>a.t-b.t||a.h-b.h);
    $('tp-'+layout+'-bytes').innerHTML=ordered.map(({h,t})=>`<span class="tp-byte ${h>=2?'selected':''}">H${h}<small>t${t}</small></span>`).join('');
  }
  function renderHeads(reset=false){
    const x=controls('tp',reset),{pt,dt,dr,ds,de,peers}=x,L=512,pStride=8/pt*L,dStride=8/dt*L;
    $('tp-owners').innerHTML=peers.map(({pr,ps,pe,a,b})=>`<div class="tp-route"><div><b>P${pr}</b><div class="tp-heads">${heads(ps,pe,a,b)}</div></div><span class="tp-arrow">H[${a},${b}) →</span><div><b>D${dr}</b><div class="tp-heads">${heads(ds,de,a,b)}</div></div></div>`).join('');
    const descriptors=peers.map(({pr,ps,a,b})=>{
      const pBase=0x100000+pr*0x10000,dBase=0x800000+dr*0x10000,pOffset=(a-ps)*L,dOffset=(a-ds)*L;
      return {pr,dr,a,b,pBase,dBase,pStride,dStride,pOffset,dOffset,pAddress:pBase+7*pStride+pOffset,dAddress:dBase+9*dStride+dOffset,bytes:(b-a)*L};
    });
    $('tp-addresses').innerHTML=addressTable(descriptors.map(r=>[
      `P${r.pr} → D${r.dr}<br>H[${r.a},${r.b})`,
      `${hex(r.pBase)} + 7×${r.pStride} + ${r.pOffset}<br><b>${hex(r.pAddress)}</b>`,
      `${hex(r.dBase)} + 9×${r.dStride} + ${r.dOffset}<br><b>${hex(r.dAddress)}</b>`,`${r.bytes} B`
    ]),['head 片段','P 源地址','D 目标地址','长度']);
    $('tp-addresses').dataset.example=JSON.stringify({...x,descriptors});
  }
  function component(tp,kind){
    const h=8/tp;
    return kind==='conv'?{shape:[3,3*h*2],widths:[h*2,h*2,h*2],bytes:3*3*h*2*2,stride:tp===2?192:128,dtype:2}:
      {shape:[h,2,2],bytes:h*2*2*4,stride:tp===2?96:64,dtype:4};
  }
  function convBar(side,rank,c,offsets,width){
    const parts=c.widths.map((w,j)=>{
      const start=offsets[j];
      return `<div class="tp-projection"><b>${['Q','K','V'][j]}</b><div class="tp-channel">${start?`<span style="flex:${start}">0:${start}</span>`:''}<span class="selected" style="flex:${width}">${start}:${start+width}</span>${start+width<w?`<span style="flex:${w-start-width}">${start+width}:${w}</span>`:''}</div></div>`;
    }).join('');
    return `<div class="tp-conv-line"><b>${side}${rank}</b>${parts}</div>`;
  }
  function renderMamba(reset=false){
    const x=controls('mamba',reset),{pt,dt,dr,ds,de,peers}=x,kind=$('mamba-component').value;
    const p=component(pt,kind),d=component(dt,kind),descriptors=[],diagrams=[];
    for(const {pr,ps,pe,a,b} of peers){
      const pBase=(kind==='conv'?0x100000:0x200000)+pr*0x10000;
      const dBase=(kind==='conv'?0x800000:0x900000)+dr*0x10000;
      const add=(label,pOffset,dOffset,bytes)=>descriptors.push({pr,dr,label,pBase,dBase,pStride:p.stride,dStride:d.stride,pOffset,dOffset,pAddress:pBase+5*p.stride+pOffset,dAddress:dBase+9*d.stride+dOffset,bytes});
      if(kind==='conv'){
        const width=(b-a)*2,pStart=(a-ps)*2,dStart=(a-ds)*2;
        diagrams.push(`<div class="tp-conv-pair"><small>P${pr} → D${dr} · 每行都做相同的三段切片；数字为段内通道区间，着色部分参与复制</small>${convBar('P',pr,p,[pStart,pStart,pStart],width)}${convBar('D',dr,d,[dStart,dStart,dStart],width)}</div>`);
        let pp=0,dp=0;
        for(let j=0;j<3;j++){
          for(let row=0;row<3;row++)add(`${['Q','K','V'][j]} · row ${row}`,(row*p.shape[1]+pp+pStart)*2,(row*d.shape[1]+dp+dStart)*2,width*2);
          pp+=p.widths[j];dp+=d.widths[j];
        }
      }else{
        const L=2*2*4;
        diagrams.push(`<div class="tp-route"><div><b>P${pr} · recurrent</b><div class="tp-heads">${heads(ps,pe,a,b)}</div></div><span class="tp-arrow">${(b-a)*L} B →</span><div><b>D${dr}</b><div class="tp-heads">${heads(ds,de,a,b)}</div></div></div>`);
        add(`head [${a},${b})`,(a-ps)*L,(a-ds)*L,(b-a)*L);
      }
    }
    $('mamba-shapes').textContent=`全局 H=8，d=2，conv R=3。P ${kind} shape=[${p.shape.join(', ')}]，payload=${p.bytes} B，stride=${p.stride} B；D shape=[${d.shape.join(', ')}]，payload=${d.bytes} B，stride=${d.stride} B。`;
    $('mamba-slices').innerHTML=diagrams.join('');
    $('mamba-addresses').innerHTML=`<p class="tp-settings">组件基址：${peers.map(({pr})=>`P${pr}=${hex((kind==='conv'?0x100000:0x200000)+pr*0x10000)}`).join('，')}；D${dr}=${hex((kind==='conv'?0x800000:0x900000)+dr*0x10000)}。共 ${descriptors.length} 段，${descriptors.reduce((s,r)=>s+r.bytes,0)} B。</p>`+addressTable(descriptors.map(r=>[
      `P${r.pr} → D${r.dr} · ${r.label}`,`${r.pOffset} / ${r.dOffset}`,`${hex(r.pAddress)} → ${hex(r.dAddress)}`,`${r.bytes} B`
    ]),['状态片段','块内偏移 P / D（B）','P 源地址 → D 目标地址','长度']);
    $('mamba-addresses').dataset.example=JSON.stringify({...x,kind,p,d,descriptors});
  }
  $('tp-direction').addEventListener('change',()=>renderHeads(true));$('tp-rank').addEventListener('change',()=>renderHeads());
  $('mamba-direction').addEventListener('change',()=>renderMamba(true));$('mamba-rank').addEventListener('change',()=>renderMamba());$('mamba-component').addEventListener('change',()=>renderMamba());
  renderHeads(true);renderMamba(true);
})();
