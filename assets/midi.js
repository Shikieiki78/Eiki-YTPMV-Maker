/* Standard MIDI File reader; independent of browser / rendering. */
(function(root){
  'use strict';
  function parse(buffer){
    const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let pos=0,limit=bytes.length,events=0;
    const need=n=>{if(pos+n>limit)throw Error('MIDI 数据不完整或事件长度无效');};
    const u8=()=>{need(1);return bytes[pos++];};
    const u16=()=>{need(2);const n=view.getUint16(pos);pos+=2;return n;};
    const u32=()=>{need(4);const n=view.getUint32(pos);pos+=4;return n;};
    const tag=()=>String.fromCharCode(u8(),u8(),u8(),u8());
    const vlq=()=>{let n=0;for(let i=0;i<4;i++){const b=u8();n=n*128+(b&127);if(!(b&128))return n;}throw Error('MIDI 可变长度整数超过 4 字节');};
    if(tag()!=='MThd')throw Error('请选择标准 .mid / .midi 文件');
    const headerLength=u32();if(headerLength<6)throw Error('MIDI 文件头无效');need(headerLength);
    const format=u16(),count=u16(),division=u16();pos+=headerLength-6;
    if(format>1)throw Error('暂不支持 Format 2 的独立序列，请导出为 Format 0 或 1');
    if(!count||(format===0&&count!==1)||!division)throw Error('MIDI 轨道数或时间单位无效');
    let ticksPerSecond=null;
    if(division&0x8000){const fps=256-(division>>8),subframes=division&255;if(![24,25,29,30].includes(fps)||!subframes)throw Error('不支持的 SMPTE 时间单位');ticksPerSecond=(fps===29?30000/1001:fps)*subframes;}
    const tracks=[],tempos=[];let endTick=0;
    for(let index=0;index<count;){
      const type=tag(),size=u32();need(size);const end=pos+size;
      if(type!=='MTrk'){pos=end;continue;}
      limit=end;const track={index,name:'',notes:[]};let tick=0,running=0;
      while(pos<end){
        if(++events>1000000)throw Error('MIDI 事件过多，请先导出所需分轨');
        tick+=vlq();let status=u8();
        if(status<128){if(!running)throw Error('MIDI running status 无效');pos--;status=running;}
        else if(status<240)running=status;
        else running=0;
        if(status===255){const meta=u8(),len=vlq();need(len);
          if(meta===3)track.name=new TextDecoder().decode(bytes.subarray(pos,pos+len)).replace(/\0/g,'').trim();
          if(meta===81){if(len!==3)throw Error('MIDI 速度事件长度无效');const us=bytes[pos]*65536+bytes[pos+1]*256+bytes[pos+2];if(!us)throw Error('MIDI 速度不能为零');tempos.push({tick,us});}
          pos+=len;if(meta===47){if(len!==0)throw Error('MIDI 轨道结束事件无效');break;}
        }else if(status===240||status===247){const len=vlq();need(len);pos+=len;}
        else if(status<240){const kind=status>>4,channel=status&15,d1=u8(),d2=(kind===12||kind===13)?0:u8();if(d1>127||d2>127)throw Error('MIDI 音符数据无效');if(kind===9&&d2>0)track.notes.push({tick,pitch:d1,velocity:d2,channel});}
        else throw Error('MIDI 包含不支持的系统事件');
      }
      endTick=Math.max(endTick,tick);pos=end;limit=bytes.length;tracks.push(track);index++;
    }
    tempos.sort((a,b)=>a.tick-b.tick);
    const tempoMap=[{tick:0,seconds:0,us:500000}];
    for(const t of tempos){const last=tempoMap[tempoMap.length-1];if(t.tick===last.tick)last.us=t.us;else tempoMap.push({...t,seconds:last.seconds+(t.tick-last.tick)*last.us/(division*1000000)});}
    function seconds(tick){if(ticksPerSecond)return tick/ticksPerSecond;let lo=0,hi=tempoMap.length;while(lo<hi){const mid=(lo+hi)>>1;if(tempoMap[mid].tick<=tick)lo=mid+1;else hi=mid;}const t=tempoMap[lo-1];return t.seconds+(tick-t.tick)*t.us/(division*1000000);}
    for(const track of tracks){track.name||='轨道 '+(track.index+1);track.channels=[...new Set(track.notes.map(n=>n.channel))];track.notes.forEach(n=>n.seconds=seconds(n.tick));}
    return {format,division,tracks,tempoMap,duration:seconds(endTick),timing:ticksPerSecond?'smpte':'ppq'};
  }
  function triggers(midi,trackIndex,channel=-1){const track=midi.tracks.find(t=>t.index===trackIndex);if(!track)return [];const seen=new Set(),out=[];for(const n of track.notes){if(channel!==-1&&n.channel!==channel)continue;if(!seen.has(n.tick)){seen.add(n.tick);out.push(n.seconds);}}return out;}
  // Global MIDI clock T = local audio time + placement of the audio clip.
  // A material onset is placed at noteTime + materialOffset; + is always later.
  function at(times,audioSeconds,audioOffsetMs=0,materialOffsetMs=0){
    const midiSeconds=audioSeconds+audioOffsetMs/1000;
    const materialSeconds=midiSeconds-materialOffsetMs/1000;
    let lo=0,hi=times.length;while(lo<hi){const mid=(lo+hi)>>1;if(times[mid]<=materialSeconds+1e-9)lo=mid+1;else hi=mid;}
    const index=lo-1;
    return {index,midiSeconds,materialSeconds,audioSeconds,noteSeconds:index<0?null:times[index],elapsedMs:index<0?null:Math.max(0,(materialSeconds-times[index])*1000)};
  }
  function atBpm(bpm,elapsedMs,materialOffsetMs=0){
    const period=60000/bpm,local=elapsedMs-materialOffsetMs;
    const index=local<0?-1:Math.floor((local+1e-7)/period);
    return {index,elapsedMs:index<0?null:Math.max(0,local-index*period)};
  }
  function normalizePreview(s){
    if(!s)return s;
    const out=JSON.parse(JSON.stringify(s));
    if(out.offset_rule==='midi_seconds = audio_seconds - audio_offset_ms / 1000'){
      out.audio_offset_ms=-out.audio_offset_ms;
      out.offset_rule='midi_seconds = audio_seconds + audio_offset_ms / 1000';
    }
    return out;
  }
  const api={parse,triggers,at,atBpm,normalizePreview};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MidiTimeline=api;
})(typeof window!=='undefined'?window:globalThis);
