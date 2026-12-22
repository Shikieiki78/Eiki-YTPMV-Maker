#target aftereffects
(function(){

// json.jsxinc
/* Standalone ES3 JSON codec. Parses data without eval or third-party AE globals. */
var YTPMVJSON=(function(){
 function parse(s){var p=0,depth=0;function ws(){while(p<s.length&&/\s/.test(s.charAt(p)))p++;}function fail(){throw Error('JSON 格式错误，位置 '+p);}function str(){var out='';p++;while(p<s.length){var c=s.charAt(p++);if(c==='"')return out;if(c==='\\'){c=s.charAt(p++);var m={'"':'"','\\':'\\','/':'/','b':'\b','f':'\f','n':'\n','r':'\r','t':'\t'};if(c==='u'){var h=s.substr(p,4);if(!/^[0-9a-fA-F]{4}$/.test(h))fail();out+=String.fromCharCode(parseInt(h,16));p+=4;}else if(m.hasOwnProperty(c))out+=m[c];else fail();}else {if(c.charCodeAt(0)<32)fail();out+=c;}}fail();}
 function value(){ws();if(++depth>100)throw Error('JSON 嵌套过深');var c=s.charAt(p),v,k;if(c==='"')v=str();else if(c==='['){p++;v=[];ws();if(s.charAt(p)!==']'){while(true){v.push(value());ws();if(s.charAt(p)!==',')break;p++;}}if(s.charAt(p++)!==']')fail();}else if(c==='{'){p++;v={};ws();if(s.charAt(p)!=='}'){while(true){ws();if(s.charAt(p)!=='"')fail();k=str();if(k==='__proto__'||k==='constructor'||k==='prototype')throw Error('JSON 属性名不受支持');ws();if(s.charAt(p++)!==':')fail();v[k]=value();ws();if(s.charAt(p)!==',')break;p++;}}if(s.charAt(p++)!=='}')fail();}else {var start=p;
 // Limit each match to its token. Copying the entire remaining JSON per
 // number is quadratic on large project files in ExtendScript.
 while(p<s.length&&' \t\r\n,]}'.indexOf(s.charAt(p))<0)p++;
 var match=/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)$/.exec(s.substring(start,p));if(!match)fail();k=match[0];if(k==='true')v=true;else if(k==='false')v=false;else if(k==='null')v=null;else {v=Number(k);if(!isFinite(v))fail();}}depth--;return v;}var result=value();ws();if(p!==s.length)fail();return result;}
 function stringify(v){function quote(s){return '"'+s.replace(/["\\\x00-\x1f]/g,function(c){var m={'"':'\\"','\\':'\\\\','\b':'\\b','\f':'\\f','\n':'\\n','\r':'\\r','\t':'\\t'};return m[c]||'\\u'+('0000'+c.charCodeAt(0).toString(16)).slice(-4);})+'"';}function enc(x,d){if(d>100)throw Error('JSON 嵌套过深');if(x===null)return 'null';if(typeof x==='string')return quote(x);if(typeof x==='number')return isFinite(x)?String(x):'null';if(typeof x==='boolean')return String(x);if(typeof x!=='object')return undefined;var a=[],k,t;if(x instanceof Array){for(k=0;k<x.length;k++)a.push(enc(x[k],d+1)||'null');return '['+a.join(',')+']';}for(k in x)if(Object.prototype.hasOwnProperty.call(x,k)){t=enc(x[k],d+1);if(t!==undefined)a.push(quote(k)+':'+t);}return '{'+a.join(',')+'}';}return enc(v,0);}
 return {parse:parse,stringify:stringify};
})();

var JSON=YTPMVJSON;

// ../project-timing.js
/* Integer project-frame timeline shared by browser, Node and AE 2021 (ES3). */
(function(root){
 function valid(p){
  if(!p||p.time_unit!=='project-frames'||typeof p.start_frame!=='number'||!isFinite(p.start_frame)||p.start_frame<0||Math.floor(p.start_frame)!==p.start_frame||p.start_frame>6480000||(p.end_frame!==null&&(typeof p.end_frame!=='number'||!isFinite(p.end_frame)||p.end_frame<p.start_frame||Math.floor(p.end_frame)!==p.end_frame||p.end_frame>6480000)))throw Error('选段起止须为非负整数项目帧，终点不能早于起点');
  if(typeof p.rate!=='number'||!isFinite(p.rate)||Math.abs(p.rate)<.1||Math.abs(p.rate)>8||Math.abs(p.rate*100-Math.round(p.rate*100))>1e-7)throw Error('速度须为 ±0.10–±8.00，最多两位小数');
 }
 function bounds(p,duration,fps){
  valid(p);if(!(duration>0)||!isFinite(duration)||(fps!==30&&fps!==60))throw Error('素材时长或项目帧率无效');
  var total=Math.max(1,Math.ceil(duration*fps/Math.abs(p.rate)-1e-7)),end=p.end_frame===null?total-1:Math.min(p.end_frame,total-1);
  if(p.start_frame>=total||end<p.start_frame)throw Error('选段起点超出素材项目帧范围');
  return {start:p.start_frame,end:end,total:total,length:end-p.start_frame+1};
 }
 function ytpmvPosition(start,end,rate,elapsed,index,alternate,hide){
  var freeze=start===end,reverse=(rate<0)!==(alternate&&index>=0&&index%2===1),active=freeze||(elapsed!==null&&elapsed<end-start+1),offset=Math.min(end-start,Math.max(0,elapsed===null?0:Math.floor(elapsed+1e-7)));
  var frame=elapsed===null?end:reverse?start:end;
  if(active)frame=reverse?end-offset:start+offset;
  if(freeze)frame=start;
  return {frame:frame,visible:freeze||active||!hide,active:active};
 }
 function sourceIndex(time,sourceFps,count){return Math.max(0,Math.min(count-1,Math.floor(time*sourceFps+1e-7)));}
 var api={valid:valid,bounds:bounds,position:ytpmvPosition,sourceIndex:sourceIndex};if(typeof module==='object'&&module.exports)module.exports=api;else root.ProjectTiming=api;
})(this);


// timing-core.js
/* Pure time model. ES3 syntax so the same code can run in JSX and tests. */
(function (root) {
    var Grid=typeof module==='object'&&module.exports?require('../project-timing.js'):root.ProjectTiming;
    function finite(n) { return typeof n === 'number' && isFinite(n); }
    function prepare(input, media) {
        var p = {}, i, f, last = null;
        if (!media || !finite(media.duration) || media.duration <= 0) throw Error('无法读取素材时长');
        var b;
        if(input.grid){b=Grid.bounds({time_unit:'project-frames',start_frame:input.startFrame,end_frame:input.endFrame,rate:input.rate},media.duration,input.fps);p.grid=true;p.startFrame=b.start;p.endFrame=b.end;p.sourceFps=input.sourceFps;if(!finite(p.sourceFps)||p.sourceFps<=0)throw Error('缺少源视频固定帧率');}
        // ExtendScript mis-evaluates chained ternaries here; keep grid and legacy paths explicit.
        if(input.grid){p.start=b.start*Math.abs(input.rate)/input.fps;p.end=b.end*Math.abs(input.rate)/input.fps;}
        else {p.start=input.start;p.end=input.end===null?media.duration:input.end;}
        p.rate = input.rate;
        p.duration = input.duration;
        p.fps = input.fps;
        p.alternate = input.alternate === true;
        p.hide = input.hide === true;
        if (!finite(p.start) || !finite(p.end) || p.start < 0 || p.end < p.start || p.end > media.duration + 1e-7) throw Error('源选段超出素材范围');
        if (p.start === p.end) p.start = Math.min(p.start, media.duration);
        p.end = Math.min(p.end, media.duration);
        if (!finite(p.rate) || Math.abs(p.rate) < 0.1 || Math.abs(p.rate) > 8 || Math.abs(p.rate * 100 - Math.round(p.rate * 100)) > 1e-7) throw Error('速度须为 ±0.10–±8.00，最多两位小数');
        if (p.fps !== 30 && p.fps !== 60) throw Error('项目帧率须为 30 或 60');
        if (!finite(p.duration) || p.duration <= 0 || p.duration > 10800 || Math.abs(p.duration * p.fps - Math.round(p.duration * p.fps)) > 1e-6) throw Error('项目长度须为整项目帧且不超过三小时');
        p.length = input.grid?b.length/p.fps:(p.end - p.start) / Math.abs(p.rate);
        p.processingDuration = Math.max(p.duration, Math.ceil(p.length * p.fps - 1e-7) / p.fps);
        if (p.processingDuration > 10800) throw Error('变速后的素材处理长度超过 AE 三小时上限，请缩短选段或提高速度');
        if (!input.events || !(input.events instanceof Array)) throw Error('缺少触发帧列表');
        p.events = [];
        for (i = 0; i < input.events.length; i++) {
            f = input.events[i];
            if (!finite(f) || Math.floor(f) !== f || f / p.fps <= -10800 || f / p.fps > 10800) throw Error('触发时间须为有效的整数项目帧');
            p.events.push(f);
        }
        p.events.sort(function (a, b) { return a - b; });
        var unique = [];
        for (i = 0; i < p.events.length; i++) {
            if (p.events[i] !== last) unique.push(p.events[i]);
            last = p.events[i];
        }
        p.events = unique;
        return p;
    }
    function endpoint(p) { return p.end - Math.min(0.000001, (p.end - p.start) / 2); }
    function processedSource(p, time) {
        var last = endpoint(p), distance = Math.max(0, time) * Math.abs(p.rate);
        return p.rate < 0 ? Math.max(p.start, last - distance) : Math.min(last, p.start + distance);
    }
    function sample(p, elapsed, index) {
        if (p.start === p.end) return {source: p.start, time: 0, visible: true, active: true};
        var last = endpoint(p), reverse = (p.rate < 0) !== (p.alternate && index >= 0 && index % 2 === 1);
        var distance = elapsed === null ? null : Math.max(0, elapsed) * Math.abs(p.rate);
        var active = distance !== null && distance < p.end - p.start - 1e-7 / p.fps;
        var source = elapsed === null ? last : reverse ? p.start : last;
        if (active) source = reverse ? Math.max(p.start, last - distance) : Math.min(last, p.start + distance);
        var time = (p.rate < 0 ? last - source : source - p.start) / Math.abs(p.rate);
        return {source: source, time: time, visible: active || !p.hide, active: active};
    }
    function at(p, frame) {
        var lo = 0, hi = p.events.length, mid;
        while (lo < hi) { mid = Math.floor((lo + hi) / 2); if (p.events[mid] <= frame) lo = mid + 1; else hi = mid; }
        return sample(p, lo ? (frame - p.events[lo - 1]) / p.fps : null, lo - 1);
    }
    var api = {prepare: prepare, endpoint: endpoint, processedSource: processedSource, sample: sample, at: at};
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.YTPMVTiming = api;
})(this);

var YTPMVTiming=this.YTPMVTiming;

// expressions.js
/* AE JavaScript expression templates. Stable marker roles avoid layer-name links. */
(function (root) {
    var core = typeof module === 'object' && module.exports ? require('./timing-core.js') : root.YTPMVTiming;
    function role(comp, tag) {
        var found = null;
        for (var i = 1; i <= comp.numLayers; i++) {
            var layer = comp.layer(i);
            if (layer.marker.numKeys && layer.marker.key(1).comment === tag) {
                if (found !== null) throw Error('重复的 YTPMV 控制层');
                found = layer;
            }
        }
        if (found === null) throw Error('缺少 YTPMV 控制层');
        return found;
    }
    function settings(c) {
        var p = {start: Number(c.effect('YTPMV_START')(1)), end: Number(c.effect('YTPMV_END')(1)), rate: Number(c.effect('YTPMV_RATE')(1))};
        if (!isFinite(p.start) || !isFinite(p.end) || !isFinite(p.rate) || p.start < 0 || p.end < p.start || Math.abs(p.rate) < 0.1 || Math.abs(p.rate) > 8) throw Error('素材选段或速度无效');
        return p;
    }
    var shared = role.toString() + '\n' + settings.toString() + '\n' + core.endpoint.toString() + '\n';
    function eventPrelude() {
        return role.toString() + '\nvar p={fps:1/thisComp.frameDuration};\n' + eventBody();
    }
    function eventBody() {
        return 'var m = role(thisComp, "ytpmv:events:1").marker;\n' +
            'var frame = Math.floor(time * p.fps + 1e-7); var now = frame / p.fps;\n' +
            'var k = m.nearestKey(now).index; if (m.key(k).time > now + 1e-7) k--;\n' +
            'var event = k > 0 && m.key(k).comment.indexOf("note:") === 0 ? m.key(k) : null;\n' +
            'var eventIndex = event ? Number(event.comment.substring(5)) : -1;\n';
    }
    function processing() {
        // AE nested time rounding can land on an adjacent frame at an epsilon endpoint.
        // Preserve the logical frame selection, then sample safely inside that frame.
        return shared + core.processedSource.toString() + '\n' +
            'var p = settings(role(thisComp, "ytpmv:time:1"));\n' +
            'if (p.end > thisLayer.source.duration + 1e-7 || (p.end-p.start)/Math.abs(p.rate) > thisComp.duration + 1e-7) throw Error("素材选段或有效长度超出合成范围");\n' +
            'var sourceFrameDuration = thisLayer.source.frameDuration;\n' +
            'var sourceTime = processedSource(p, time);\n' +
            'if (p.start === p.end) sourceTime = Math.min(sourceTime, Math.max(0, thisLayer.source.duration - 0.000001));\n' +
            'var sourceFrame = Math.floor(sourceTime / sourceFrameDuration + 0.000001);\n' +
            'Math.min((sourceFrame + 0.25) * sourceFrameDuration, Math.max(0, thisLayer.source.duration - 0.000001));';
    }
    function instance(visibility) {
        // Keep the original source-frame target through the inverse time map. This is
        // necessary when an already reversed/speed-adjusted precomp is reversed again.
        return shared + core.sample.toString() + '\n' +
            'var c = role(thisComp, "ytpmv:play:1");\n' +
            'var p = settings(role(thisLayer.source, "ytpmv:time:1"));\n' +
            'if ((p.end-p.start)/Math.abs(p.rate) > thisLayer.source.duration + 1e-7) throw Error("有效片段长于素材处理合成");\n' +
            'p.fps = 1 / thisComp.frameDuration; p.hide = c.effect("YTPMV_HIDE")(1) > 0; p.alternate = c.effect("YTPMV_ALTERNATE")(1) > 0;\n' +
            eventBody() +
            'var s = event ? sample(p, Math.max(0, now - event.time), eventIndex) : {source: endpoint(p), visible: p.start === p.end || !p.hide};\n' +
            (visibility ? '(c.effect("YTPMV_MANUAL")(1) > 0 || s.visible) ? value : 0;' :
            'var manual = c.effect("YTPMV_MANUAL")(1) > 0;\n' +
            'var sourceFrameDuration = role(thisLayer.source, "ytpmv:source:1").source.frameDuration;\n' +
            'var sourceFrame = Math.floor(s.source / sourceFrameDuration + 0.000001);\n' +
            'var targetSource = Math.max(p.start, Math.min(endpoint(p), (sourceFrame + 0.25) * sourceFrameDuration));\n' +
            'var mappedTime = (p.rate < 0 ? endpoint(p) - targetSource : targetSource - p.start) / Math.abs(p.rate);\n' +
            'Math.max(0, Math.min(thisLayer.source.duration - 0.000001, manual ? c.effect("YTPMV_TIME")(1) : mappedTime));');
    }
    function gridSettings(c, fps) {
        var p={time_unit:'project-frames',start_frame:Number(c.effect('YTPMV_START_FRAME')(1)),end_frame:Number(c.effect('YTPMV_END_FRAME')(1)),rate:Number(c.effect('YTPMV_RATE')(1))};
        // Slider Control is float32, while the time grid uses signed hundredths.
        var exact=Math.round(p.rate*100)/100;
        if(Math.abs(p.rate-exact)<=Math.abs(exact)*6e-8)p.rate=exact;
        valid(p);p.fps=fps;return p;
    }
    var grid=typeof module==='object'&&module.exports?require('../project-timing.js'):root.ProjectTiming;
    function gridPrelude(){return role.toString()+'\n'+grid.valid.toString()+'\n'+gridSettings.toString()+'\n';}
    function gridProcessing(sourceFps){
        return gridPrelude()+grid.sourceIndex.toString()+'\n'+
            'var c=role(thisComp,"ytpmv:time:1"),p=gridSettings(c,1/thisComp.frameDuration);\n'+
            'var f=Math.max(0,Math.min(p.end_frame-p.start_frame,Math.floor(time*p.fps+1e-7)));\n'+
            'var t=(p.rate<0?p.end_frame-f:p.start_frame+f)*Math.abs(p.rate)/p.fps;\n'+
            'var r=Number(c.effect("YTPMV_SOURCE_FPS")(1));if(!(r>0))throw Error("源帧率无效");\n'+
            // Select the web frame by its precise rate, then seek on AE's own
            // footage grid. An intentional slider override keeps its custom step.
            'var step=1/r;\n'+
            (sourceFps>0?'var originalFps='+Number(sourceFps)+';if(Math.abs(r-originalFps)<=originalFps*6e-8){r=originalFps;step=thisLayer.source.frameDuration||1/r;}\n':'')+
            'var n=sourceIndex(t,r,Math.max(1,Math.ceil(thisLayer.source.duration/step-1e-7)));\n'+
            'Math.min((n+0.5)*step,Math.max(0,thisLayer.source.duration-0.000001));';
    }
    function gridInstance(visibility){
        return gridPrelude()+grid.position.toString()+'\n'+
            'var c=role(thisComp,"ytpmv:play:1"),p=gridSettings(role(thisLayer.source,"ytpmv:time:1"),1/thisComp.frameDuration);\n'+eventBody()+
            'var elapsed=event?frame-Math.round(event.time*p.fps):null;\n'+
            'var s;if(!event){s={frame:p.end_frame,visible:p.start_frame===p.end_frame||!(c.effect("YTPMV_HIDE")(1)>0)};}else{s=ytpmvPosition(p.start_frame,p.end_frame,p.rate,elapsed,eventIndex,c.effect("YTPMV_ALTERNATE")(1)>0,c.effect("YTPMV_HIDE")(1)>0);}\n'+
            (visibility?'(c.effect("YTPMV_MANUAL")(1)>0||s.visible)?value:0;':
            'var f=p.rate<0?p.end_frame-s.frame:s.frame-p.start_frame;\n'+
            'if(c.effect("YTPMV_MANUAL")(1)>0)f=Math.floor(Number(c.effect("YTPMV_FRAME")(1))+1e-7);\n'+
            'Math.max(0,Math.min(Math.floor(thisLayer.source.duration*p.fps+1e-7)-1,f))/p.fps;');
    }
    var api = {gridProcessing:gridProcessing,gridInstance:gridInstance,processing: processing, instance: instance, eventPrelude: eventPrelude};
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.YTPMVExpressions = api;
})(this);

var YTPMVExpressions=this.YTPMVExpressions;

// build.jsxinc
/* AE 2021 host adapter. No menus, localized property names or user-project reset. */
var YTPMVAE = (function () {
    // One native undo group per synchronous operation, shared by nested modules.
    // Never carry this depth across ScriptUI callbacks or separate evalScript calls.
    var undoDepth = 0;
    function beginUndo(name) {
        if (undoDepth === 0) app.beginUndoGroup(name);
        undoDepth++;
    }
    function endUndo() {
        if (undoDepth < 1) throw Error('YTPMV undo scope is not open');
        undoDepth--;
        if (undoDepth === 0) app.endUndoGroup();
    }
    function tag(item, role, id) { item.comment = 'ytpmv:stage-a:1|' + role + '|' + id; }
    function marker(layer, time, text) { layer.property('ADBE Marker').setValueAtTime(time, new MarkerValue(text)); }
    function slider(layer, name, value) {
        var effect = layer.property('ADBE Effect Parade').addProperty('ADBE Slider Control');
        effect.name = name;
        effect.property('ADBE Slider Control-0001').setValue(value);
    }
    function control(comp, name, role, id) {
        var layer = comp.layers.addNull(comp.duration);
        layer.name = name;
        tag(layer, role, id);
        marker(layer, -10800, role);
        layer.guideLayer = true;
        layer.shy = true;
        return layer;
    }
    function remap(layer, expression) {
        layer.frameBlendingType = FrameBlendingType.NO_FRAME_BLEND; layer.timeRemapEnabled = true;
        layer.outPoint = layer.containingComp.duration;
        var prop = layer.property('ADBE Time Remapping');
        prop.expression = expression;
        if (prop.expressionError) throw Error(prop.expressionError);
    }
    function visibility(layer, expression, name) {
        name=name||'YTPMV_显示控制';
        var effects=layer.property('ADBE Effect Parade');
        if(effects.property(name))throw Error('显示控制效果名称已存在');
        if(!effects.canAddProperty('ADBE Geometry2'))throw Error('缺少 AE 原生变换效果');
        var effect=effects.addProperty('ADBE Geometry2');effect.name=name;
        try{
            effect.property('ADBE Geometry2-0009').setValue(0);
            effect.property('ADBE Geometry2-0010').setValue(0);
            var opacity=effect.property('ADBE Geometry2-0008');opacity.setValue(100);opacity.expression=expression;
            // AE 18 can transiently disable a valid expression on first
            // assignment. Re-evaluate once, then propagate any persistent error.
            if(opacity.expressionError){
                opacity.expression='';
                opacity.expression=expression;
                if(opacity.expressionError||!opacity.expressionEnabled)throw Error(opacity.expressionError||'显示控制表达式未启用');
            }
        }catch(e){effect.remove();throw e;}
        return effect;
    }
    function checkHost() {
        if (parseInt(app.version, 10) !== 18) throw Error('当前时间骨架仅验收 AE 2021（18.x）');
        if (!app.project) throw Error('请先建立 AE 工程');
        if (app.project.expressionEngine !== 'javascript-1.0') throw Error('请在工程设置中选择 JavaScript 表达式引擎；导入器不会自动修改现有工程');
    }
    function create(footage, input) {
        checkHost();
        if (!(footage instanceof FootageItem) || !footage.hasVideo) throw Error('请选择 AE 可读取的图片或视频');
        var still=input.still===true;if(!!footage.mainSource.isStill!==still)throw Error('关联文件的图片／视频类型与配置不一致');
        if (footage.width < 4 || footage.height < 4 || footage.pixelAspect !== 1) throw Error('时间骨架阶段仅支持宽高至少 4 像素的方形像素素材');
        var p = YTPMVTiming.prepare(input, {duration: still?1/input.fps:footage.duration});
        var id = 'a' + (new Date().getTime()) + '-' + Math.floor(Math.random() * 1000000);
        var made = [], folder, processing, instance, main, source, layer, ctl, i;
        function comp(name, width, height) {
            var c = app.project.items.addComp(name, width, height, 1, p.duration, p.fps);
            made.push(c); c.parentFolder = folder; c.motionBlur = false; c.frameBlending = false;
            c.preserveNestedFrameRate = false; c.displayStartTime = 0;
            return c;
        }
        beginUndo('YTPMV Material Timing');
        try {
            folder = app.project.items.addFolder('YTPMV 时间骨架-' + footage.name);
            made.push(folder); tag(folder, 'folder', id);
            processing = comp('素材处理-' + footage.name, footage.width, footage.height);
            processing.duration = p.processingDuration;
            tag(processing, 'processing', id);
            source = processing.layers.add(footage);
            source.name = still?'源图片':'源视频'; source.audioEnabled = false; tag(source, 'source', id);
            marker(source, -10800, 'ytpmv:source:1');
            ctl = control(processing, '时间处理参数', 'ytpmv:time:1', id);
            if(p.grid){slider(ctl,'YTPMV_START_FRAME',p.startFrame);slider(ctl,'YTPMV_END_FRAME',p.endFrame);slider(ctl,'YTPMV_SOURCE_FPS',p.sourceFps);}else{slider(ctl, 'YTPMV_START', p.start); slider(ctl, 'YTPMV_END', p.end);}slider(ctl, 'YTPMV_RATE', p.rate);
            if(still){source.startTime=0;source.inPoint=0;source.outPoint=p.processingDuration;}
            else remap(source, p.grid?YTPMVExpressions.gridProcessing(p.sourceFps):YTPMVExpressions.processing());
            instance = comp('连续轨道-' + footage.name, footage.width, footage.height);
            tag(instance, 'instance', id);
            layer = instance.layers.add(processing); layer.name = '处理后的素材'; layer.audioEnabled = false;
            tag(layer, 'processed-layer', id);
            ctl = control(instance, '播放控制', 'ytpmv:play:1', id);
            slider(ctl, 'YTPMV_ALTERNATE', p.alternate ? 1 : 0); slider(ctl, 'YTPMV_HIDE', p.hide ? 1 : 0);
            slider(ctl, 'YTPMV_MANUAL', 0); slider(ctl, p.grid?'YTPMV_FRAME':'YTPMV_TIME', 0);
            var events = control(instance, '触发帧', 'ytpmv:events:1', id);
            for (i = 0; i < p.events.length; i++) marker(events, p.events[i] / p.fps, 'note:' + i);
            remap(layer, p.grid?YTPMVExpressions.gridInstance(false):YTPMVExpressions.instance(false));
            visibility(layer, p.grid?YTPMVExpressions.gridInstance(true):YTPMVExpressions.instance(true));
            main = comp('时间验收-' + footage.name, footage.width, footage.height);
            tag(main, 'main', id); main.layers.add(instance).name = footage.name;
            return {id: id, plan: p, folder: folder, processing: processing, instance: instance, main: main, source: source, layer: layer, events: events};
        } catch (error) {
            for (i = made.length - 1; i >= 0; i--) { try { made[i].remove(); } catch (ignored) {} }
            throw error;
        } finally { endUndo(); }
    }
    function extend(result, duration) {
        checkHost();
        var fps = result.main.frameRate, comps = [result.processing, result.instance, result.main], i, j;
        if (typeof duration !== 'number' || !isFinite(duration) || duration < result.main.duration || duration > 10800 || Math.abs(duration * fps - Math.round(duration * fps)) > 1e-6) throw Error('新长度须为整项目帧，且不短于现有项目');
        beginUndo('YTPMV Extend Timing');
        try {
            for (i = 0; i < comps.length; i++) {
                var target = duration;
                if (i === 0) target = Math.max(duration, result.processing.duration);
                comps[i].duration = target;
                for (j = 1; j <= comps[i].numLayers; j++) comps[i].layer(j).outPoint = target;
            }
        } finally { endUndo(); }
    }
    return {beginUndo: beginUndo, endUndo: endUndo, visibility: visibility, checkHost: checkHost, create: create, extend: extend};
})();


// spatial-core.js
/* ES3 spatial adapter. Inputs are current geometry plus resolved frame samples. */
(function(root){
    function number(v){return typeof v==='number'&&isFinite(v);}
    function point(v){return v instanceof Array&&v.length===2&&number(v[0])&&number(v[1]);}
    function state(e){
        e=e||{scale:1,mirror:1,mirrorY:1,rotation:0,translateX:0,translateY:0};
        var keys=['scale','mirror','mirrorY','rotation','translateX','translateY'],p={},i;
        for(i=0;i<keys.length;i++){if(!number(e[keys[i]]))throw Error('空间状态缺少 '+keys[i]);p[keys[i]]=e[keys[i]];}
        if(p.scale<0||Math.abs(p.mirror)!==1||Math.abs(p.mirrorY)!==1)throw Error('空间缩放/翻转无效');
        p.optionsRotation=number(e.optionsRotation)?e.optionsRotation:0;return p;
    }
    function matrix(p,e,postPivot){
        var angle=e.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),sx=e.scale*e.mirror,sy=e.scale*e.mirrorY;
        var a=c*sx,b=s*sx,u=-s*sy,d=c*sy;
        var m=[a,b,u,d,p[0]-a*p[0]-u*p[1]+e.translateX,p[1]-b*p[0]-d*p[1]+e.translateY];if(postPivot){var dx=postPivot[0]-p[0],dy=postPivot[1]-p[1],r=(e.optionsRotation||0)*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r),x=dx*e.mirror,y=dy*e.mirrorY;m[4]+=dx-cs*x+sn*y;m[5]+=dy-sn*x-cs*y;}return m;
    }
    function map(m,p){return [m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];}
    function color(c){
        if(!c||!(c.hsv instanceof Array)||c.hsv.length!==3||!number(c.gray)||c.gray<0||c.gray>255||Math.floor(c.gray)!==c.gray)throw Error('描边颜色无效');
        var h=c.hsv[0],s=c.hsv[1],v=c.hsv[2];
        if(!number(h)||!number(s)||!number(v)||h<0||h>360||s<0||s>100||v<0||v>100)throw Error('描边 HSV 无效');
        if(c.mode==='gray')return [c.gray/255,c.gray/255,c.gray/255];
        if(c.mode!=='custom')throw Error('描边颜色模式无效');
        h=(h%360)/60;s/=100;v/=100;var a=v*s,x=a*(1-Math.abs(h%2-1)),m=v-a;
        var rgb=[[a,x,0],[x,a,0],[0,a,x],[0,x,a],[x,0,a],[a,0,x]][Math.floor(h)];
        return [Math.round((rgb[0]+m)*255)/255,Math.round((rgb[1]+m)*255)/255,Math.round((rgb[2]+m)*255)/255];
    }
    function prepare(W,H,g,material,frame,canvas,primitiveOnly){
        if(!number(W)||!number(H)||W<4||H<4)throw Error('源尺寸无效');
        if(!g||g.coordinate_space!=='frame-normalized'||!point(g.anchor)||!g.transform)throw Error('阶段 B 需要当前 frame-normalized 几何');
        if(g.options_pivot!==undefined&&g.options_pivot!=='frame-center')throw Error('未知动效选项中心规则');
        var t=g.transform,f=g.frame;
        if(!point(t.position_px)||!number(t.rotation_deg)||!number(t.scale)||t.scale<0)throw Error('静态素材变换无效');
        if(!f||f.mode!=='custom'||f.units!=='source-pixels'||!point(f.center)||f.center[0]!==.5||f.center[1]!==.5||!point(f.anchor))throw Error('阶段 B 需要明确的自定义素材框');
        if(f.shape!=='rectangle'&&f.shape!=='ellipse'&&f.shape!=='polygon'&&f.shape!=='star')throw Error('尚未支持的素材框');
        if(!number(f.width_px)||!number(f.height_px)||!number(f.radius_px)||f.width_px<0||f.height_px<0||f.radius_px<0)throw Error('素材框尺寸无效');
        if((f.shape==='polygon'||f.shape==='star')&&(!number(f.points)||Math.floor(f.points)!==f.points||f.points<3||f.points>1000||!number(f.outer_radius_px)||f.outer_radius_px<0||!number(f.rotation_deg)))throw Error('多边形参数无效');
        if(f.shape==='star'&&(!number(f.inner_radius_px)||f.inner_radius_px<0))throw Error('星形内半径无效');
        if(f.round_corners_px!==undefined&&(!number(f.round_corners_px)||f.round_corners_px<0))throw Error('圆角半径无效');
        var extent=Math.max(f.outer_radius_px,f.shape==='star'?f.inner_radius_px:0);
        var w=(f.shape==='polygon'||f.shape==='star')?2*extent:f.width_px,h=(f.shape==='polygon'||f.shape==='star')?2*extent:f.height_px;
        var rect={x:W/2-w/2,y:H/2-h/2,w:w,h:h,radius:f.shape==='rectangle'?Math.min(f.radius_px,w/2,h/2):0};
        var ma=[rect.x+w*g.anchor[0],rect.y+h*g.anchor[1]],fa=[rect.x+w*f.anchor[0],rect.y+h*f.anchor[1]];
        var ms=state(material),fe=state(frame),stroke=f.stroke;
        if(!stroke||!number(stroke.width_px)||stroke.width_px<0||stroke.width_px>50||typeof stroke.scale_with_frame!=='boolean'||! /^(inside|outside|center)$/.test(stroke.alignment))throw Error('描边参数无效');
        var rgb=color(stroke.color),fm=matrix(fa,fe,g.options_pivot==='frame-center'?[W/2,H/2]:null),corners=[[rect.x,rect.y],[rect.x+w,rect.y],[rect.x+w,rect.y+h],[rect.x,rect.y+h]];
        var outerFactor=1;if(stroke.alignment==='inside')outerFactor=0;else if(stroke.alignment==='center')outerFactor=.5;
        var pad=outerFactor*stroke.width_px*(stroke.scale_with_frame?fe.scale:1),rx=2,ry=2,i,p;
        for(i=0;i<corners.length;i++){p=map(fm,corners[i]);rx=Math.max(rx,Math.abs(p[0]-W/2)+pad+2);ry=Math.max(ry,Math.abs(p[1]-H/2)+pad+2);}
        var size=primitiveOnly?[4,4]:canvas||[Math.max(4,Math.ceil(rx)*2),Math.max(4,Math.ceil(ry)*2)];
        if(!point(size)||size[0]<4||size[1]<4||size[0]>30000||size[1]>30000||Math.floor(size[0])!==size[0]||Math.floor(size[1])!==size[1])throw Error('动效画布尺寸须为 4–30000 的整数');
        if(!primitiveOnly&&(size[0]<2*rx||size[1]<2*ry))throw Error('动效画布不足以容纳当前素材框和描边');
        return {optionsCenter:g.options_pivot==='frame-center'?[W/2,H/2]:null,width:W,height:H,rect:rect,shape:f.shape,points:f.points,radius:f.outer_radius_px,polygonRotation:f.rotation_deg,innerRadius:f.inner_radius_px,roundCorners:f.round_corners_px||0,
            materialAnchor:ma,frameAnchor:fa,material:ms,frame:fe,transform:t,stroke:stroke,color:rgb,
            canvas:size,origin:[size[0]/2-W/2,size[1]/2-H/2]};
    }
    function primitive(W,H,g){return prepare(W,H,g,null,null,null,true);}
    var api={primitive:primitive,prepare:prepare,state:state,matrix:matrix,map:map};
    if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVSpatialCore=api;
})(this);

var YTPMVSpatialCore=this.YTPMVSpatialCore;

// compound-core.js
/* Ordered shape stacks. All stored lengths and offsets are in source pixels. */
(function(root){
 function finite(n){return typeof n==='number'&&isFinite(n);}
 function bounds(x,y,rx,ry){return {left:x-rx,top:y-ry,right:x+rx,bottom:y+ry};}
 function join(a,b){
  if(!a)return b;if(!b)return a;
  return {left:Math.min(a.left,b.left),top:Math.min(a.top,b.top),right:Math.max(a.right,b.right),bottom:Math.max(a.bottom,b.bottom)};
 }
 function intersect(a,b){
  if(!a||!b)return null;
  var r={left:Math.max(a.left,b.left),top:Math.max(a.top,b.top),right:Math.min(a.right,b.right),bottom:Math.min(a.bottom,b.bottom)};
  return r.left<r.right&&r.top<r.bottom?r:null;
 }
 function active(m){return m.effects.length||m.flip.enabled||m.flip.vertical_enabled||m.flip.four_step_enabled||m.rotation.enabled;}
 function normalized(s){
  var c=s.compound_frame;
  if(c.parts)return c;
  if(!c.a||!c.b)throw Error('缺少双框几何');
  var a=JSON.parse(JSON.stringify(c.a)),b=JSON.parse(JSON.stringify(c.b));
  a.id=1;b.id=2;a.angle_deg=b.angle_deg=0;
  var mode='group';if(active(a.motion)||active(b.motion))mode=active(s.frame_effect)?'legacy-combined':'individual';
  return {parts:[a,b],operators:[c.operation],motion_mode:mode};
 }
 function prepare(s,W,H,core,spatial,effects){
  var original=s.compound_frame;
  core.keys(original,original.parts?'parts|operators|motion_mode|pivot_mode':'a|b|operation','组合框');
  var c=normalized(s),list=c.parts,ops=c.operators,mode=c.motion_mode;
  if(!(list instanceof Array)||!list.length||!(ops instanceof Array)||ops.length!==list.length-1||
   (mode!=='group'&&mode!=='individual'&&mode!=='legacy-combined'))throw Error('组合框列表或动效模式无效');
  if(c.pivot_mode!==undefined&&c.pivot_mode!=='frame-offset'&&c.pivot_mode!=='shape-center')throw Error('形状锚点模式无效');
  var maxW=0,maxH=0;
  var result={parts:[],operators:ops,mode:mode,selection:null,envelope:null},seen={};
  for(var i=0;i<list.length;i++){
   var part=list[i],op=ops[i-1];
   core.keys(part,'id|offset_px|angle_deg|frame|motion','组合框形状');
   if(i&&op!=='union'&&op!=='intersection'&&op!=='xor'&&op!=='subtract')throw Error('未知形状合并方式');
   if(!part||!finite(part.id)||Math.floor(part.id)!==part.id||part.id<1||part.id>9007199254740991||seen['$'+part.id]||
    !(part.offset_px instanceof Array)||part.offset_px.length!==2||!finite(part.offset_px[0])||!finite(part.offset_px[1])||
    !finite(part.angle_deg)||(i===0?part.frame!==undefined:!part.frame))throw Error('组合框形状编号、位置或旋转无效');
   seen['$'+part.id]=true;
   var g=JSON.parse(JSON.stringify(s.geometry));
   if(i){g.frame=JSON.parse(JSON.stringify(part.frame));g.frame.stroke=s.geometry.frame.stroke;g.frame.anchor=s.geometry.frame.anchor;}
   if(i)core.keys(part.frame,'mode|shape|units|center|anchor|width_px|height_px|radius_px|points|outer_radius_px|inner_radius_px|round_corners_px|rotation_deg|aspect|locked|ratio|stroke','局部框几何');
   var path=spatial.primitive(W,H,g),motion=part.motion;
   if(!motion||motion.unsupported_effects&&motion.unsupported_effects.length)throw Error('形状动效无效');
   core.keys(motion,'effect_type|scale|translate|flip|rotation|effects|unsupported_effects','形状动效');
   var entries=core.stack(motion.effects,false).geometry,options=core.options(motion);
   for(var j=0;j<entries.length;j++)if(entries[j].type==='opacity')throw Error('局部形状需要几何动效');
   var animated=mode!=='group'&&active(motion),center=[W/2+part.offset_px[0],H/2+part.offset_px[1]];
   var halfW=path.rect.w/2,halfH=path.rect.h/2,angle=(part.angle_deg%360)*Math.PI/180,co=Math.abs(Math.cos(angle)),si=Math.abs(Math.sin(angle));
   var box=bounds(center[0],center[1],halfW*co+halfH*si,halfW*si+halfH*co);
   result.selection=join(result.selection,box);
   maxW=Math.max(maxW,path.rect.w);maxH=Math.max(maxH,path.rect.h);
   result.parts.push({id:part.id,path:path,center:center,angle:part.angle_deg%360,animated:animated,entries:entries,options:options,box:box});
  }
  // The reference is fixed before offsets and boolean operators. A rotated
  // path needs an inverse rotation of its local anchor to keep its rest pose.
  var dx=0,dy=0;
  if(c.pivot_mode==='frame-offset'){
   dx=(s.geometry.frame.anchor[0]-.5)*maxW;dy=(s.geometry.frame.anchor[1]-.5)*maxH;
   result.sharedAnchor=[W/2+dx,H/2+dy];
  }
  for(i=0;i<list.length;i++){
   var item=result.parts[i];op=ops[i-1];box=item.box;center=item.center;
   halfW=item.path.rect.w/2;halfH=item.path.rect.h/2;angle=item.angle*Math.PI/180;
   item.pivot=[center[0]+dx,center[1]+dy];
   item.localAnchor=[dx*Math.cos(angle)+dy*Math.sin(angle),dy*Math.cos(angle)-dx*Math.sin(angle)];
   if(item.animated){
    var env=effects.envelope(item.entries);
    var rx=halfW+Math.abs(item.localAnchor[0]),ry=halfH+Math.abs(item.localAnchor[1]);
    var radius=Math.sqrt(rx*rx+ry*ry)*env.scale+Math.sqrt(dx*dx+dy*dy)+Math.sqrt(env.x*env.x+env.y*env.y);
    box=bounds(center[0],center[1],radius,radius);
   }
   if(!halfW||!halfH)box=null;
   if(!i)result.envelope=box;
   else if(op==='intersection')result.envelope=intersect(result.envelope,box);
   else if(op!=='subtract')result.envelope=join(result.envelope,box);
  }
  result.group=mode==='individual'?[]:s.frame_effect.effects;
  result.groupActive=mode!=='individual'&&active(s.frame_effect);
  return result;
 }
 function layout(c,r,g,W,H,effects){
  var b=c.selection;
  if(r.width>0&&r.height>0)b={left:r.left,top:r.top,right:r.left+r.width,bottom:r.top+r.height};
  function pivot(p){return [b.left+(b.right-b.left)*p[0],b.top+(b.bottom-b.top)*p[1]];}
  var center=pivot([.5,.5]),anchor=pivot(g.frame.anchor),env=effects.envelope(c.group);
  if(c.sharedAnchor){
   if(c.parts.length===1)anchor=c.parts[0].pivot;
   else if(c.mode==='individual')anchor=c.sharedAnchor;
  }
  var ext=c.mode==='group'?b:c.envelope||b;
  var x=Math.max(Math.abs(ext.left-anchor[0]),Math.abs(ext.right-anchor[0])),y=Math.max(Math.abs(ext.top-anchor[1]),Math.abs(ext.bottom-anchor[1]));
  var pad=2+g.frame.stroke.width_px*Math.max(1,env.scale);
  var rx=Math.max(Math.abs(ext.left-W/2),Math.abs(ext.right-W/2)),ry=Math.max(Math.abs(ext.top-H/2),Math.abs(ext.bottom-H/2));
  if(c.groupActive){
   var dx=anchor[0]-center[0],dy=anchor[1]-center[1];
   var radius=Math.sqrt(x*x+y*y)*env.scale+Math.sqrt(dx*dx+dy*dy)+Math.sqrt(env.x*env.x+env.y*env.y);
   rx=Math.abs(center[0]-W/2)+radius;ry=Math.abs(center[1]-H/2)+radius;
  }
  var size=[2*Math.ceil(rx+pad),2*Math.ceil(ry+pad)];
  if(size[0]>30000||size[1]>30000)throw Error('组合框运动所需画布超过 AE 的 30000 像素上限');
  return {materialAnchor:pivot(g.anchor),frameAnchor:anchor,optionsCenter:center,canvas:size,origin:[size[0]/2-W/2,size[1]/2-H/2]};
 }
 var api={prepare:prepare,layout:layout};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVCompoundCore=api;
})(this);

var YTPMVCompoundCore=this.YTPMVCompoundCore;

// compound-shapes.jsxinc
/* Native vector groups feed each successive Merge Paths operator. Paint only the final outline. */
var YTPMVCompoundShapes=(function(){
 var mergeTypes={union:2,subtract:3,intersection:4,xor:5};
 var attributes=['ADBE Vector Position','ADBE Vector Scale','ADBE Vector Rotation'];
 function populate(root,plan,reference,pathAt,role){
  for(var i=0;i<plan.parts.length;i++){
   var part=plan.parts[i],group=root.addProperty('ADBE Vector Group'),index=group.propertyIndex;
   group.name='形状 '+part.id;
   var source=reference?reference+'.content('+index+')':null;
   pathAt(group.property('ADBE Vectors Group'),part.path,[0,0],source);
   var t=group.property('ADBE Vector Transform Group');
   t.property('ADBE Vector Anchor').setValue(part.localAnchor);
   t.property(attributes[0]).setValue(part.pivot);
   t.property(attributes[2]).setValue(part.angle);
   if(part.path.rect.w===0||part.path.rect.h===0)t.property(attributes[1]).setValue([0,0]);
   if(source){
    var props=['anchorPoint','position','scale','rotation','skew','skewAxis'];
    var nativeNames=['ADBE Vector Anchor',attributes[0],attributes[1],attributes[2],'ADBE Vector Skew','ADBE Vector Skew Axis'];
    for(var j=0;j<props.length;j++)
     t.property(nativeNames[j]).expression=role.toString()+'\n'+source+'.transform.'+props[j]+';';
   }
   if(i){
    var merge=root.addProperty('ADBE Vector Filter - Merge'),mode=merge.property('ADBE Vector Merge Type');
    mode.setValue(mergeTypes[plan.operators[i-1]]);
    if(reference&&mode.canSetExpression)mode.expression=role.toString()+'\n'+reference+'.content('+merge.propertyIndex+')("ADBE Vector Merge Type");';
   }
  }
 }
 function slider(l,name,value){
  var control=l.property('ADBE Effect Parade').addProperty('ADBE Slider Control');
  control.name=name;control.property(1).setValue(value);
 }
 function expression(prop,code){
  prop.expression=code;if(prop.expressionError)throw Error(prop.expressionError);
 }
 function animate(r,plan,role,createNull,transform){
  var root=r.spatial.mask.property('ADBE Root Vectors Group');
  for(var i=0;i<plan.parts.length;i++){
   var part=plan.parts[i];if(!part.animated)continue;
   var tag='ytpmv:shape-part:'+part.id;
   var l=createNull(r.instance,'形状 '+part.id+'-动效',tag,r.id),o=part.options;
   transform(l,[0,0],[0,0],[100,100],0);
   if(plan.sharedAnchor){
    var point=l.property('ADBE Effect Parade').addProperty('ADBE Point Control');
    point.name='YTPMV_OPTIONS_CENTER';
    point.property(1).setValue([part.center[0]-part.pivot[0],part.center[1]-part.pivot[1]]);
   }
   slider(l,'YTPMV_FLIP_X',o.horizontal?1:0);slider(l,'YTPMV_FLIP_Y',o.vertical?1:0);
   slider(l,'YTPMV_FOUR',o.four?1:0);slider(l,'YTPMV_ROTATE',o.rotate?1:0);slider(l,'YTPMV_ANGLE',o.angle);
   for(var j=0;j<part.entries.length;j++){
    var e=part.entries[j],fields=YTPMVEffectCore.fields(e);
    for(var k=0;k<fields.length;k++)slider(l,YTPMVEffectCore.name(j,fields[k]),YTPMVEffectCore.fieldValue(e,fields[k],k));
   }
   var base=YTPMVEffectExpressions.prelude(part.entries),layerTransform=l.property('ADBE Transform Group');
   var kinds=['position','scale','rotation'],names=['ADBE Position','ADBE Scale','ADBE Rotate Z'];
   for(j=0;j<3;j++)expression(layerTransform.property(names[j]),YTPMVEventExpressions.transform(kinds[j],[0,0],base));
   var group=root.property(i===0?1:2*i).property('ADBE Vector Transform Group');
   var prefix=role.toString()+'\nvar t=role(thisComp,"'+tag+'").transform;\n';
   expression(group.property(attributes[0]),prefix+'value+t.position;');
   expression(group.property(attributes[1]),prefix+'var s=t.scale;s[0]&&s[1]?[value[0]*s[0]/100,value[1]*s[1]/100]:[0,0];');
   expression(group.property(attributes[2]),prefix+'var s=t.scale;t.rotation+value*(s[0]*s[1]<0?-1:1);');
  }
 }
 return {populate:populate,animate:animate};
})();


// spatial.jsxinc
/* AE 2021 native shape layers and two independent spatial branches. */
var YTPMVSpatial=(function(){
    function role(comp,tag){
        var found=null;
        for(var i=1;i<=comp.numLayers;i++){
            var l=comp.layer(i);
            if(l.marker.numKeys&&l.marker.key(1).comment===tag){if(found)throw Error('Duplicate spatial role');found=l;}
        }
        if(!found)throw Error('Missing spatial role '+tag);return found;
    }
    function tag(layer,name,id){
        layer.comment='ytpmv:spatial:1|'+name+'|'+id;
        layer.property('ADBE Marker').setValueAtTime(-10800,new MarkerValue(name));
    }
    function transform(layer,anchor,position,scale,rotation){
        var t=layer.property('ADBE Transform Group');
        t.property('ADBE Anchor Point').setValue(anchor);t.property('ADBE Position').setValue(position);
        t.property('ADBE Scale').setValue(scale);t.property('ADBE Rotate Z').setValue(rotation);
    }
    function motion(layer,pivot,e,origin,center){var m=YTPMVSpatialCore.matrix(pivot,e,center),pos=YTPMVSpatialCore.map(m,pivot);transform(layer,pivot,[origin[0]+pos[0],origin[1]+pos[1]],[100*e.scale*e.mirror,100*e.scale*e.mirrorY],e.rotation);}
    function nullLayer(comp,name,kind,id){
        var l=comp.layers.addNull(comp.duration);l.name=name;l.guideLayer=true;tag(l,kind,id);return l;
    }
    function pathAt(root,p,center,reference){
        var pathType,props,values;
        // ExtendScript associates chained conditional operators differently from Node.
        if(p.shape==='rectangle'){
            pathType='ADBE Vector Shape - Rect';props=['ADBE Vector Rect Size','ADBE Vector Rect Position','ADBE Vector Rect Roundness'];
            values=[[p.rect.w,p.rect.h],center,p.rect.radius];
        }else if(p.shape==='ellipse'){
            pathType='ADBE Vector Shape - Ellipse';props=['ADBE Vector Ellipse Size','ADBE Vector Ellipse Position'];
            values=[[p.rect.w,p.rect.h],center];
        }else{
            pathType='ADBE Vector Shape - Star';props=['ADBE Vector Star Type','ADBE Vector Star Points','ADBE Vector Star Position','ADBE Vector Star Rotation','ADBE Vector Star Outer Radius','ADBE Vector Star Outer Roundess'];
            values=[p.shape==='star'?1:2,p.points,center,p.polygonRotation,p.radius,0];
        }
        if(p.shape==='star'){props.push('ADBE Vector Star Inner Radius','ADBE Vector Star Inner Roundess');values.push(p.innerRadius,0);}
        var path=root.addProperty(pathType);
        function assign(prop,value,source){
            if(reference && prop.canSetExpression)prop.expression=role.toString()+'\n'+reference+source+';';
            else prop.setValue(value);
        }
        for(var i=0;i<props.length;i++)assign(path.property(props[i]),values[i],'.content(1)("'+props[i]+'")');
        if(p.shape==='polygon'||p.shape==='star'){
            var corners=root.addProperty('ADBE Vector Filter - RC');corners.name='YTPMV_RoundCorners';
            assign(corners.property('ADBE Vector RoundCorner Radius'),p.roundCorners,'.content(2)("ADBE Vector RoundCorner Radius")');
        }
    }
    function shape(comp,p,name,kind,id,stroke,linked,compound){
        var l=comp.layers.addShape();l.name=name;l.outPoint=comp.duration;tag(l,kind,id);
        transform(l,[0,0],[0,0],[100,100],0);
        var root=l.property('ADBE Root Vectors Group'),reference=linked?'role(thisComp,"ytpmv:shape-mask:1")':null;
        if(compound)YTPMVCompoundShapes.populate(root,compound,reference,pathAt,role);
        else pathAt(root,p,[p.width/2,p.height/2],reference);
        if(stroke){
            var paint=root.addProperty('ADBE Vector Graphic - Stroke');
            paint.property('ADBE Vector Stroke Color').setValue(p.color);
            paint.property('ADBE Vector Stroke Line Join').setValue(2);
            paint.property('ADBE Vector Stroke Width').setValue(p.stroke.width_px*(p.stroke.alignment==='center'?1:2));
            if(!p.stroke.scale_with_frame)paint.property('ADBE Vector Stroke Width').expression=role.toString()+'\nvar xy=role(thisComp,"ytpmv:frame-motion:1").transform.scale;var sc=Math.max(Math.abs(xy[0]),Math.abs(xy[1]))/100; sc>0 ? value/sc : 0;';
        }else root.addProperty('ADBE Vector Graphic - Fill').property('ADBE Vector Fill Color').setValue([1,1,1]);
        return l;
    }
    function strokeOpacity(shape){
        // The stroke path is already linked to the mask. Only access its
        // local path and parent, even during repeated imports and reordering.
        var dimensions='var dim=thisLayer.content(1)("ADBE Vector Rect Size");var positive=dim[0]>0&&dim[1]>0;';
        if(shape==='ellipse')dimensions=dimensions.replace('ADBE Vector Rect Size','ADBE Vector Ellipse Size');
        else if(shape==='polygon')dimensions='var positive=thisLayer.content(1)("ADBE Vector Star Outer Radius")>0;';
        else if(shape==='star')dimensions='var path=thisLayer.content(1);var positive=Math.max(path("ADBE Vector Star Outer Radius"),path("ADBE Vector Star Inner Radius"))>0;';
        else if(shape==='compound')dimensions='var positive=true;';
        return 'var frameCtl=thisLayer.parent;var sc=frameCtl.transform.scale;\n'+dimensions+'\npositive && sc[0]!==0 && sc[1]!==0 ? frameCtl.transform.opacity : 0;';
    }
    function create(footage,timing,geometry,materialState,frameState,canvas,compound){
        YTPMVAE.checkHost();
        var p=compound?YTPMVSpatialCore.primitive(footage.width,footage.height,geometry):YTPMVSpatialCore.prepare(footage.width,footage.height,geometry,materialState,frameState,canvas);
        var r=YTPMVAE.create(footage,timing);
        YTPMVAE.beginUndo('YTPMV Spatial Layout');
        try{
            var mask=shape(r.instance,p,'框形状-裁切','ytpmv:shape-mask:1',r.id,false,false,compound);
            if(compound){
                var basis=YTPMVCompoundCore.layout(compound,mask.sourceRectAtTime(0,false),geometry,p.width,p.height,YTPMVEffectCore);
                for(var key in basis)if(basis.hasOwnProperty(key))p[key]=basis[key];
            }
            r.instance.width=r.main.width=p.canvas[0];r.instance.height=r.main.height=p.canvas[1];
            var top=r.main.layer(1);transform(top,[p.canvas[0]/2,p.canvas[1]/2],[p.canvas[0]/2,p.canvas[1]/2],[100,100],0);
            var material=nullLayer(r.instance,'素材动效-锚点','ytpmv:material-motion:1',r.id);
            var frame=nullLayer(r.instance,'框动效-锚点','ytpmv:frame-motion:1',r.id);
            // AE nulls start at zero opacity. Both controllers multiply the user's own keys.
            material.property('ADBE Transform Group').property('ADBE Opacity').setValue(100);
            frame.property('ADBE Transform Group').property('ADBE Opacity').setValue(100);
            motion(material,p.materialAnchor,p.material,p.origin,p.optionsCenter);motion(frame,p.frameAnchor,p.frame,p.origin,p.optionsCenter);
            r.layer.parent=material;
            var t=p.transform;
            transform(r.layer,[p.width/2,p.height/2],[p.width/2+t.position_px[0],p.height/2+t.position_px[1]],[t.scale*100,t.scale*100],t.rotation_deg);
            r.layer.name='素材基础构图';
            r.layer.property('ADBE Marker').setValueAtTime(-10800,new MarkerValue('ytpmv:spatial-content:1'));
            mask.parent=frame;transform(mask,[0,0],[0,0],[100,100],0);
            mask.moveBefore(r.layer);r.layer.trackMatteType=TrackMatteType.ALPHA;
            var stroke=shape(r.instance,p,'框描边','ytpmv:shape-stroke:1',r.id,true,true,compound);
            stroke.parent=frame;transform(stroke,[0,0],[0,0],[100,100],0);stroke.moveBefore(mask);
            var strokeMatte=null;
            if(p.stroke.alignment!=='center'){
                strokeMatte=shape(r.instance,p,'描边范围','ytpmv:stroke-matte:1',r.id,false,true,compound);
                strokeMatte.parent=frame;transform(strokeMatte,[0,0],[0,0],[100,100],0);strokeMatte.moveBefore(stroke);
                stroke.trackMatteType=p.stroke.alignment==='inside'?TrackMatteType.ALPHA:TrackMatteType.ALPHA_INVERTED;
            }
            if(p.optionsCenter){
                var posName='ADBE Vector Star Position';if(p.shape==='rectangle')posName='ADBE Vector Rect Position';else if(p.shape==='ellipse')posName='ADBE Vector Ellipse Position';
                var controllers=[material,frame];for(var ci=0;ci<controllers.length;ci++){var control=controllers[ci].property('ADBE Effect Parade').addProperty('ADBE Point Control');control.name='YTPMV_OPTIONS_CENTER';control.property(1).setValue(p.optionsCenter);if(!compound)control.property(1).expression=role.toString()+'\nrole(thisComp,"ytpmv:shape-mask:1").content(1)("'+posName+'");';}
            }
            material.moveToBeginning();frame.moveToBeginning();
            YTPMVAE.visibility(stroke,strokeOpacity(compound?'compound':p.shape));
            r.spatial={plan:p,material:material,frame:frame,mask:mask,stroke:stroke,strokeMatte:strokeMatte};
            return r;
        }catch(e){
            // All three compositions and the folder belong to this failed create call.
            try{r.main.remove();r.instance.remove();r.processing.remove();r.folder.remove();}catch(ignored){}
            throw e;
        }finally{YTPMVAE.endUndo();}
    }
    function animateParts(r,compound){YTPMVCompoundShapes.animate(r,compound,role,nullLayer,transform);}
    return {create:create,strokeOpacity:strokeOpacity,animateParts:animateParts};
})();


// events-expressions.js
/* Modern AE expressions; outer JSX generator remains ES3. */
(function(root){
 var E=typeof module==='object'&&module.exports?require('./expressions.js'):root.YTPMVExpressions;
 function noteOptions(layer,index){
  var x=1,y=1,phase=((index%4)+4)%4;
  if(layer.effect('YTPMV_FOUR')(1)>0){if(phase===1||phase===2)x=-1;if(phase>=2)y=-1;}
  else {if(layer.effect('YTPMV_FLIP_X')(1)>0&&index%2!==0)x=-1;if(layer.effect('YTPMV_FLIP_Y')(1)>0&&index%2!==0)y=-1;}
  var r=0;if(layer.effect('YTPMV_ROTATE')(1)>0)r=((index%36000)*(Math.round(layer.effect('YTPMV_ANGLE')(1)*100)%36000)%36000)/100;
  return {x:x,y:y,r:r};
 }
 function clock(kind){return E.eventPrelude()+'\n'+(kind==='index'?'eventIndex;':'event ? frame-Math.round(event.time*p.fps) : -1;');}
 function transform(kind,origin,stackPrelude){
  if(!origin||origin.length!==2||!isFinite(origin[0])||!isFinite(origin[1]))throw Error('无效的坐标原点');
  var code='var ytpmvOrigin=['+Number(origin[0])+','+Number(origin[1])+'];\n'+E.eventPrelude()+'\n'+noteOptions.toString()+'\nvar o=noteOptions(thisLayer,eventIndex);\n';
  code+='var optionCenter=anchorPoint;try{var candidate=thisLayer.effect("YTPMV_OPTIONS_CENTER")(1);var pointValue=candidate.value===undefined?candidate:candidate.value;if(pointValue.length>=2&&isFinite(pointValue[0])&&isFinite(pointValue[1]))optionCenter=pointValue;}catch(ignored){}\n';
  if(stackPrelude){
   code+=stackPrelude;
   if(kind==='scale')return code+'[value[0]*z.scaleX*o.x,value[1]*z.scaleY*o.y];';
   if(kind==='rotation')return code+'o.r+o.x*o.y*(value+z.rotation);';
   return code+'var dx=(value[0]-optionCenter[0]-ytpmvOrigin[0]+z.translateX)*o.x,dy=(value[1]-optionCenter[1]-ytpmvOrigin[1]+z.translateY)*o.y;var a=o.r*Math.PI/180;\n[optionCenter[0]+ytpmvOrigin[0]+Math.cos(a)*dx-Math.sin(a)*dy,optionCenter[1]+ytpmvOrigin[1]+Math.sin(a)*dx+Math.cos(a)*dy];';
  }
  if(kind==='scale')return code+'[value[0]*o.x,value[1]*o.y];';
  if(kind==='rotation')return code+'o.r+o.x*o.y*value;';
  return code+'var dx=(value[0]-optionCenter[0]-ytpmvOrigin[0])*o.x,dy=(value[1]-optionCenter[1]-ytpmvOrigin[1])*o.y;var a=o.r*Math.PI/180;\n[optionCenter[0]+ytpmvOrigin[0]+Math.cos(a)*dx-Math.sin(a)*dy,optionCenter[1]+ytpmvOrigin[1]+Math.sin(a)*dx+Math.cos(a)*dy];';
 }
 var api={clock:clock,transform:transform};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVEventExpressions=api;
})(this);

var YTPMVEventExpressions=this.YTPMVEventExpressions;

// events.jsxinc
/* Continuous MIDI binding. Sync updates events only, preserving native edits. */
var YTPMVEvents=(function(){
 function role(comp,tag){var found=null;for(var i=1;i<=comp.numLayers;i++){var l=comp.layer(i),m=l.property('ADBE Marker');if(m.numKeys&&m.keyValue(1).comment===tag){if(found)throw Error('Duplicate role '+tag);found=l;}}if(!found)throw Error('Missing role '+tag);return found;}
 function integer(n){return typeof n==='number'&&isFinite(n)&&Math.floor(n)===n;}
 function options(o){if(!o)throw Error('Missing options');var keys=['horizontal','vertical','four','rotate'];for(var i=0;i<keys.length;i++)if(typeof o[keys[i]]!=='boolean')throw Error('Invalid options');if(typeof o.angle!=='number'||!isFinite(o.angle)||Math.abs(o.angle)>360000||Math.abs(o.angle*100-Math.round(o.angle*100))>1e-6)throw Error('Invalid angle');}
 function preflight(outer,packet,sync){
  YTPMVAE.checkHost();
  if(!(outer instanceof AVLayer)||!(outer.source instanceof CompItem)||outer.stretch!==100||outer.timeRemapEnabled)throw Error('需要未伸缩、未额外时间重映射的连续实例层');
  var comp=outer.source,fps=comp.frameRate,start=outer.startTime*fps;
  if(outer.containingComp.frameRate!==fps||Math.abs(start-Math.round(start))>1e-6)throw Error('实例需同帧率且起点对齐项目帧');
  if(!packet||packet.format!=='ytpmv-ae-midi'||packet.version!==1||packet.fps!==fps||!(packet.frames instanceof Array)||packet.frames.length>50000||!integer(packet.materialOffsetFrames))throw Error('无效 MIDI 事件包');
  var b=packet.binding,s=packet.source;
  if(!b||typeof b.file_id!=='string'||!b.file_id||!integer(b.track_index)||b.track_index<0||!integer(b.channel)||b.channel< -1||b.channel>15||!s||typeof s.filename!=='string'||!s.filename||!packet.options)throw Error('缺少 MIDI 来源绑定');
  options(packet.options.material);options(packet.options.frame);
  var count=0,i,j;
  for(i=1;i<=app.project.numItems;i++){var c=app.project.item(i);if(c instanceof CompItem)for(j=1;j<=c.numLayers;j++)if(c.layer(j) instanceof AVLayer&&c.layer(j).source===comp)count++;}
  if(count!==1)throw Error('实例合成被多条轨道共享，请先建立独立实例');
  var events=role(comp,'ytpmv:events:1'),mat=role(comp,'ytpmv:material-motion:1'),frame=role(comp,'ytpmv:frame-motion:1'),content=role(comp,'ytpmv:spatial-content:1');
  if(events.startTime!==0||events.stretch!==100||mat.parent||frame.parent)throw Error('受管理控制层的时间/父级已修改');
  var local=[],last=null;start=Math.round(start);
  for(i=0;i<packet.frames.length;i++){var n=packet.frames[i];if(!integer(n)||(last!==null&&n<=last)||(n-start)/fps<=-10800||(n-start)/fps>10800)throw Error('事件帧超出范围或未严格排序');local.push(n-start);last=n;}
  var old=null;if(events.comment.indexOf('ytpmv:binding:1|')===0)old=JSON.parse(events.comment.substring(16));
  if(sync&&!old)throw Error('尚未绑定 MIDI');if(!sync&&old)throw Error('已有 MIDI 绑定，请使用同步入口');
  if(sync){
   var m=events.property('ADBE Marker');if(m.numKeys!==old.localFrames.length+1)throw Error('事件标记存在手工修改，停止同步');
   for(i=0;i<old.localFrames.length;i++)if(m.keyValue(i+2).comment!=='note:'+i||Math.abs(m.keyTime(i+2)*fps-old.localFrames[i])>1e-5)throw Error('事件标记存在手工修改，停止同步');
   if(JSON.stringify(old.packet.options)!==JSON.stringify(packet.options))throw Error('事件同步不修改逐音选项，请保留原选项包');
  }else{
   var layers=[events,mat,frame],names=['YTPMV_INDEX','YTPMV_ELAPSED','YTPMV_FLIP_X','YTPMV_FLIP_Y','YTPMV_FOUR','YTPMV_ROTATE','YTPMV_ANGLE'];
   for(i=0;i<layers.length;i++)for(j=0;j<names.length;j++)if(layers[i].property('ADBE Effect Parade').property(names[j]))throw Error('控制效果名称冲突');
   for(i=0;i<2;i++){var t=(i===0?mat:frame).property('ADBE Transform Group');var props=['ADBE Position','ADBE Scale','ADBE Rotate Z'];for(j=0;j<props.length;j++)if(t.property(props[j]).expression)throw Error('空间控制层已有表达式，停止覆盖');if(t.property('ADBE Position').dimensionsSeparated)throw Error('暂不支持分离位置维度');}
  }
  return {comp:comp,events:events,material:mat,frame:frame,content:content,start:start,local:local,old:old};
 }
 function apply(outer,packet,sync){
  var r=preflight(outer,packet,sync),m=r.events.property('ADBE Marker'),backup=[],comment=r.events.comment,changes=[],added=[],i;
  for(i=1;i<=m.numKeys;i++)backup.push({time:m.keyTime(i),value:m.keyValue(i)});
  function expression(prop,text){changes.push({prop:prop,text:prop.expression});prop.expression=text;if(prop.expressionError)throw Error(prop.expressionError);}
  function slider(layer,name,value,expr){var fx=layer.property('ADBE Effect Parade').addProperty('ADBE Slider Control');fx.name=name;added.push({layer:layer,name:name});fx.property(1).setValue(value);if(expr){fx.property(1).expression=expr;if(fx.property(1).expressionError)throw Error(fx.property(1).expressionError);}}
  YTPMVAE.beginUndo(sync?'YTPMV Sync MIDI':'YTPMV Bind MIDI');
  try{
   while(m.numKeys)m.removeKey(m.numKeys);m.setValueAtTime(-10800,new MarkerValue('ytpmv:events:1'));
   for(i=0;i<r.local.length;i++)m.setValueAtTime(r.local[i]/packet.fps,new MarkerValue('note:'+i));
   if(!sync){
    slider(r.events,'YTPMV_INDEX',-1,YTPMVEventExpressions.clock('index'));slider(r.events,'YTPMV_ELAPSED',-1,YTPMVEventExpressions.clock('elapsed'));
    var layers=[r.material,r.frame],opts=[packet.options.material,packet.options.frame],origin=[r.comp.width/2-r.content.source.width/2,r.comp.height/2-r.content.source.height/2];
    for(i=0;i<2;i++){
     var l=layers[i],o=opts[i];slider(l,'YTPMV_FLIP_X',o.horizontal?1:0);slider(l,'YTPMV_FLIP_Y',o.vertical?1:0);slider(l,'YTPMV_FOUR',o.four?1:0);slider(l,'YTPMV_ROTATE',o.rotate?1:0);slider(l,'YTPMV_ANGLE',o.angle);
     var t=l.property('ADBE Transform Group');expression(t.property('ADBE Position'),YTPMVEventExpressions.transform('position',origin));expression(t.property('ADBE Scale'),YTPMVEventExpressions.transform('scale',origin));expression(t.property('ADBE Rotate Z'),YTPMVEventExpressions.transform('rotation',origin));
    }
   }
   r.events.comment='ytpmv:binding:1|'+JSON.stringify({packet:packet,localFrames:r.local,startFrame:r.start});
   return r;
  }catch(e){
   for(i=changes.length-1;i>=0;i--)changes[i].prop.expression=changes[i].text;
   for(i=added.length-1;i>=0;i--)added[i].layer.property('ADBE Effect Parade').property(added[i].name).remove();
   while(m.numKeys)m.removeKey(m.numKeys);for(i=0;i<backup.length;i++)m.setValueAtTime(backup[i].time,backup[i].value);r.events.comment=comment;throw e;
  }finally{YTPMVAE.endUndo();}
 }
 return {bind:function(outer,packet){return apply(outer,packet,false);},sync:function(outer,packet){return apply(outer,packet,true);},inspect:function(outer,packet){return preflight(outer,packet,true);},role:role};
})();


// effects-core.js
/* ES3 deterministic geometry stack. Same numeric contract as frames.js. */
(function(root){
 function num(v,lo,hi){return typeof v==='number'&&isFinite(v)&&v>=lo&&v<=hi;}
 function prepare(entries){
  if(!(entries instanceof Array)||entries.length>32)throw Error('每层动效必须是最多 32 项的明确列表');
  var result=[],ids={},i,j,e,p,c,keys;
  for(i=0;i<entries.length;i++){
   e=entries[i];p=e&&e.params;c=p&&p.curve;
   if(!e||typeof e.id!=='string'||!e.id||ids.hasOwnProperty('$'+e.id))throw Error('动效 ID 缺失或重复');ids['$'+e.id]=true;
   if(e.type!=='scale'&&e.type!=='translate'&&e.type!=='rotate'&&e.type!=='shake'&&e.type!=='opacity')throw Error('尚未迁移的动效：'+e.type);
   if(!p||!num(p.duration_frames,1,100000)||Math.floor(p.duration_frames)!==p.duration_frames||!c||c.type!=='cubic-bezier'||!(c.control_points instanceof Array)||c.control_points.length!==4)throw Error('动效时长或曲线无效');
   for(j=0;j<4;j++)if(!num(c.control_points[j],0,1))throw Error('曲线控制点超出范围');
   if(e.type==='scale'&&(!num(p.start,0,3)||!num(p.end,0,3)))throw Error('缩放参数无效');
   if(e.type==='opacity'&&(!num(p.start,0,100)||!num(p.end,0,100)))throw Error('不透明度参数无效');
   if(e.type==='scale'&&(p.locked!==undefined||p.y_start!==undefined||p.y_end!==undefined)&&(typeof p.locked!=='boolean'||!num(p.y_start,0,3)||!num(p.y_end,0,3)))throw Error('XY 缩放参数无效');
   if(e.type==='rotate'&&(!num(p.start_deg,-360000,360000)||!num(p.end_deg,-360000,360000)))throw Error('旋转参数无效');
   if(e.type==='translate'){keys=['x_start_px','x_end_px','y_start_px','y_end_px'];for(j=0;j<keys.length;j++)if(!num(p[keys[j]],-100000,100000))throw Error('平移参数无效');if(p.mode!=='restart-on-note-on')throw Error('平移必须逐音重启');}
   if(e.type==='shake'&&(!num(p.amplitude_px,0,100000)||!num(p.frequency_hz,.01,120)||!num(p.seed,0,4294967295)||Math.floor(p.seed)!==p.seed))throw Error('震动参数无效');
   result.push(e);
  }
  return result;
 }
 function bezier(t,p){
  t=Math.max(0,Math.min(1,t));if(t===0||t===1)return t;
  function c(u,a,b){return 3*(1-u)*(1-u)*u*a+3*(1-u)*u*u*b+u*u*u;}
  var lo=0,hi=1,i,u;for(i=0;i<54;i++){u=(lo+hi)/2;if(c(u,p[0],p[2])<t)lo=u;else hi=u;}return c((lo+hi)/2,p[1],p[3]);
 }
 function imul(a,b){var ah=(a>>>16)&65535,al=a&65535,bh=(b>>>16)&65535,bl=b&65535;return (al*bl+((ah*bl+al*bh)<<16))|0;}
 function hash(seed,n){var x=(seed^imul(n+1,0x9e3779b9))>>>0;x=imul(x^(x>>>16),0x7feb352d);x=imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0;}
 function peak(seed,n){var theta=hash(seed,Math.floor(n/2))/4294967296*Math.PI*2+(n%2)*Math.PI;return [Math.cos(theta),Math.sin(theta)];}
 function axes(p){var y0=p.start,y1=p.end;if(p.locked===false){y0=p.y_start;y1=p.y_end;}return [p.start,p.end,y0,y1];}
 function sample(entries,elapsed,fps){
  var out={scale:1,scaleX:1,scaleY:1,opacity:1,rotation:0,translateX:0,translateY:0},i,e,p,u,q;
  for(i=0;i<entries.length;i++){
   e=entries[i];p=e.params;u=1;if(elapsed!==null)u=Math.max(0,Math.min(1,elapsed/p.duration_frames));q=bezier(u,p.curve.control_points);
   if(e.type==='scale'){var a=axes(p);out.scale*=a[0]+(a[1]-a[0])*q;out.scaleX=out.scale;out.scaleY*=a[2]+(a[3]-a[2])*q;}
   else if(e.type==='opacity')out.opacity*=(p.start+(p.end-p.start)*q)/100;
   else if(e.type==='rotate')out.rotation+=p.start_deg+(p.end_deg-p.start_deg)*q;
   else if(e.type==='translate'){out.translateX+=p.x_start_px+(p.x_end_px-p.x_start_px)*q;out.translateY+=p.y_start_px+(p.y_end_px-p.y_start_px)*q;}
   else if(e.type==='shake'){
    var phase=Math.max(0,elapsed||0)*p.frequency_hz*2/fps,n=Math.floor(phase),v=phase-n,s=v*v*(3-2*v),a=peak(p.seed,n),b=peak(p.seed,n+1),amp=p.amplitude_px*(1-q);
    out.translateX+=amp*(a[0]+(b[0]-a[0])*s);out.translateY+=amp*(a[1]+(b[1]-a[1])*s);
   }
  }
  return out;
 }
 function runtime(){return [num,prepare,bezier,imul,hash,peak,axes,sample].join('\n');}
 function fields(e){var a=['duration_frames','x1','y1','x2','y2'];if(e.type==='scale')return a.concat(['start','end','y_start','y_end','locked']);if(e.type==='opacity')return a.concat(['start','end']);if(e.type==='rotate')return a.concat(['start_deg','end_deg']);if(e.type==='translate')return a.concat(['x_start_px','x_end_px','y_start_px','y_end_px']);return a.concat(['amplitude_px','frequency_hz','seed_low','seed_high']);}
 function fieldValue(e,k,j){if(k==='locked')return e.params.locked===false?0:1;if(k==='y_start')return axes(e.params)[2];if(k==='y_end')return axes(e.params)[3];if(j>=1&&j<=4)return e.params.curve.control_points[j-1];if(k==='seed_low')return e.params.seed%65536;if(k==='seed_high')return Math.floor(e.params.seed/65536);return e.params[k];}
 function name(i,field){return 'YTPMV_E'+(i+1)+'_'+field;}
 function envelope(entries){var s=1,x=0,y=0;for(var i=0;i<entries.length;i++){var e=entries[i],p=e.params;if(e.type==='scale')s*=Math.max.apply(Math,axes(p));else if(e.type==='translate'){x+=Math.max(Math.abs(p.x_start_px),Math.abs(p.x_end_px));y+=Math.max(Math.abs(p.y_start_px),Math.abs(p.y_end_px));}else if(e.type==='shake'){x+=p.amplitude_px;y+=p.amplitude_px;}}return {scale:s,x:x,y:y};}
 var api={prepare:prepare,bezier:bezier,hash:hash,sample:sample,runtime:runtime,fields:fields,fieldValue:fieldValue,name:name,envelope:envelope};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVEffectCore=api;
})(this);

var YTPMVEffectCore=this.YTPMVEffectCore;

// effects-expressions.js
(function(root){
 var C=typeof module==='object'&&module.exports?require('./effects-core.js'):root.YTPMVEffectCore;
 function prelude(entries){
  C.prepare(entries);var definitions=[],i,j,e,fields,props,cp;
  function read(i,k){return 'Number(thisLayer.effect("'+C.name(i,k)+'")(1))';}
  for(i=0;i<entries.length;i++){
   e=entries[i];fields=C.fields(e);props=[];cp=[];
   for(j=0;j<fields.length;j++){var k=fields[j];if(j>=1&&j<=4)cp.push(read(i,k));else if(k==='locked')props.push('locked:('+read(i,k)+'>0)');else if(k!=='seed_low'&&k!=='seed_high')props.push(k+':'+read(i,k));}
   if(e.type==='shake')props.push('seed:word('+read(i,'seed_low')+')+65536*word('+read(i,'seed_high')+')');
   props.push('curve:{type:"cubic-bezier",control_points:['+cp.join(',')+']}');if(e.type==='translate')props.push('mode:"restart-on-note-on"');definitions.push('{id:"entry'+i+'",type:"'+e.type+'",params:{'+props.join(',')+'}}');
  }
  return C.runtime()+'\nfunction word(v){if(v<0||v>65535||Math.floor(v)!==v)throw Error("种子分量须为 0–65535 整数");return v;}\nvar stack=prepare(['+definitions.join(',')+']);\nvar elapsed=event ? frame-Math.round(event.time*p.fps) : null;\nvar z=sample(stack,elapsed,p.fps);\n';
 }
 var api={prelude:prelude};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVEffectExpressions=api;
})(this);

var YTPMVEffectExpressions=this.YTPMVEffectExpressions;

// effects.jsxinc
/* Install editable geometry controls once on a stage C instance. */
var YTPMVEffects=(function(){
 function apply(outer,material,frame,compound){
  YTPMVAE.checkHost();material=YTPMVEffectCore.prepare(material);frame=YTPMVEffectCore.prepare(frame);
  if(!(outer instanceof AVLayer)||!(outer.source instanceof CompItem)||outer.timeRemapEnabled||outer.stretch!==100)throw Error('需要阶段 C 连续实例');
  var comp=outer.source,ev=YTPMVEvents.role(comp,'ytpmv:events:1');if(ev.comment.indexOf('ytpmv:binding:1|')!==0)throw Error('请先绑定 MIDI');
  var binding=JSON.parse(ev.comment.substring(16));
  // Also verifies unique instance, clock placement and unedited event markers.
  YTPMVEvents.inspect(outer,binding.packet);
  var content=YTPMVEvents.role(comp,'ytpmv:spatial-content:1'),layers=[YTPMVEvents.role(comp,'ytpmv:material-motion:1'),YTPMVEvents.role(comp,'ytpmv:frame-motion:1')],stacks=[material,frame],origin=[comp.width/2-content.source.width/2,comp.height/2-content.source.height/2],props=['ADBE Position','ADBE Scale','ADBE Rotate Z'],kinds=['position','scale','rotation'],i,j,k;
  for(i=0;i<2;i++){
   var l=layers[i],t=l.property('ADBE Transform Group');if(l.comment.indexOf('ytpmv:effects:1|')===0)throw Error('已安装动效栈；当前入口不覆盖已有修改');
   for(j=0;j<3;j++)if(t.property(props[j]).expression!==YTPMVEventExpressions.transform(kinds[j],origin))throw Error('空间表达式已手工修改，停止覆盖');
   for(j=0;j<stacks[i].length;j++){var fields=YTPMVEffectCore.fields(stacks[i][j]);for(k=0;k<fields.length;k++)if(l.property('ADBE Effect Parade').property(YTPMVEffectCore.name(j,fields[k])))throw Error('动效控件名称冲突');}
  }
  // Compound canvas was sized from the merged resting outline and all operand motion envelopes.
  if(!compound)checkCanvas(comp,layers[1],frame);
  var added=[],changed=[],comments=[layers[0].comment,layers[1].comment];YTPMVAE.beginUndo('YTPMV Geometry Effects');
  try{
   for(i=0;i<2;i++){
    var l=layers[i],stack=stacks[i];
    for(j=0;j<stack.length;j++){
     var e=stack[j],fields=YTPMVEffectCore.fields(e);
     for(k=0;k<fields.length;k++){
      var key=fields[k],v=YTPMVEffectCore.fieldValue(e,key,k);
      var name=YTPMVEffectCore.name(j,key),fx=l.property('ADBE Effect Parade').addProperty('ADBE Slider Control');fx.name=name;added.push({layer:l,name:name});fx.property(1).setValue(v);
     }
    }
    var t=l.property('ADBE Transform Group'),prelude=YTPMVEffectExpressions.prelude(stack);
    for(j=0;j<3;j++){var p=t.property(props[j]);changed.push({p:p,text:p.expression});p.expression=YTPMVEventExpressions.transform(kinds[j],origin,prelude);if(p.expressionError)throw Error(p.expressionError);}
    var hasOpacity=false;for(var oi=0;oi<stack.length;oi++)if(stack[oi].type==='opacity')hasOpacity=true;
    if(hasOpacity){var op=t.property('ADBE Opacity');changed.push({p:op,text:op.expression});op.expression=YTPMVExpressions.eventPrelude()+'\n'+prelude+'value*z.opacity;';if(op.expressionError)throw Error(op.expressionError);
     if(i===0){var opacityName='YTPMV_不透明度动效';YTPMVAE.visibility(content,YTPMVExpressions.eventPrelude()+'\nvalue*role(thisComp,"ytpmv:material-motion:1").transform.opacity/100;',opacityName);added.push({layer:content,name:opacityName});}
    }
    l.comment='ytpmv:effects:1|'+JSON.stringify({previousComment:comments[i],entries:stack,origin:origin});
   }
   return {material:layers[0],frame:layers[1]};
  }catch(e){
   for(i=changed.length-1;i>=0;i--)changed[i].p.expression=changed[i].text;
   for(i=added.length-1;i>=0;i--)added[i].layer.property('ADBE Effect Parade').property(added[i].name).remove();
   for(i=0;i<2;i++)layers[i].comment=comments[i];throw e;
  }finally{YTPMVAE.endUndo();}
 }
 function checkCanvas(comp,layer,entries){
  var t=layer.property('ADBE Transform Group'),names=['ADBE Anchor Point','ADBE Position','ADBE Scale','ADBE Rotate Z'];
  for(var i=0;i<names.length;i++)if(t.property(names[i]).numKeys)throw Error('框已有手工关键帧，需先确定整段画布边界');
  var anchor=t.property(names[0]).value,position=t.property(names[1]).valueAtTime(0,true),scale=t.property(names[2]).valueAtTime(0,true),env=YTPMVEffectCore.envelope(entries),mask=YTPMVEvents.role(comp,'ytpmv:shape-mask:1'),path=mask.property('ADBE Root Vectors Group').property(1),size,pos;
  var type=path.matchName,prefix='ADBE Vector Rect';if(type==='ADBE Vector Shape - Ellipse')prefix='ADBE Vector Ellipse';
  if(type==='ADBE Vector Shape - Star'){
   if(path.property('ADBE Vector Star Outer Radius').numKeys||path.property('ADBE Vector Star Position').numKeys)throw Error('框路径已有动画，需先确定边界');
   var radius=path.property('ADBE Vector Star Outer Radius').value;size=[radius*2,radius*2];pos=path.property('ADBE Vector Star Position').value;
  }else{
   if(path.property(prefix+' Size').numKeys||path.property(prefix+' Position').numKeys)throw Error('框路径已有动画，需先确定边界');size=path.property(prefix+' Size').value;pos=path.property(prefix+' Position').value;
  }
  var radius=Math.sqrt(Math.pow(Math.abs(pos[0]-anchor[0])+size[0]/2,2)+Math.pow(Math.abs(pos[1]-anchor[1])+size[1]/2,2));
  var content=YTPMVEvents.role(comp,'ytpmv:spatial-content:1'),center=[comp.width/2-content.source.width/2+anchor[0],comp.height/2-content.source.height/2+anchor[1]];
  var tx=Math.abs(position[0]-center[0])+env.x,ty=Math.abs(position[1]-center[1])+env.y,maxScale=Math.max(Math.abs(scale[0]),Math.abs(scale[1]))/100*env.scale;
  var stroke=YTPMVEvents.role(comp,'ytpmv:shape-stroke:1').property('ADBE Root Vectors Group').property('ADBE Vector Graphic - Stroke').property('ADBE Vector Stroke Width'),pad=stroke.valueAtTime(0,true);if(!stroke.expression)pad*=maxScale;
  radius=radius*maxScale+Math.sqrt(tx*tx+ty*ty)+pad+2;
  if(layer.property('ADBE Effect Parade').property('YTPMV_OPTIONS_CENTER')){radius+=Math.sqrt(Math.pow(anchor[0]-content.source.width/2,2)+Math.pow(anchor[1]-content.source.height/2,2));center=[comp.width/2,comp.height/2];}
  if(center[0]-radius<0||center[1]-radius<0||center[0]+radius>comp.width||center[1]+radius>comp.height)throw Error('动效画布不足以容纳整段框运动，请先扩大动效合成和主合成');
 }
 return {apply:apply};
})();


// pixel-effects-core.js
/* Native AE pixel-effect plan. Pixel processing belongs to Adobe effects. */
(function(root){
 var G=typeof module==='object'&&module.exports?require('./effects-core.js'):root.YTPMVEffectCore;
 function num(v,a,b){return typeof v==='number'&&isFinite(v)&&v>=a&&v<=b;}
 function prepare(entries){
  if(!(entries instanceof Array)||entries.length>32)throw Error('像素动效必须是最多 32 项的明确列表');
  var ids={},out=[],i,j,e,p,c;
  for(i=0;i<entries.length;i++){
   e=entries[i];p=e&&e.params;c=p&&p.curve;
   if(!e||typeof e.id!=='string'||!e.id||ids.hasOwnProperty('$'+e.id))throw Error('像素动效 ID 缺失或重复');ids['$'+e.id]=true;
   if(e.type!=='blur'&&e.type!=='flash')throw Error('不支持的像素动效：'+e.type);
   if(!p||!num(p.duration_frames,1,100000)||Math.floor(p.duration_frames)!==p.duration_frames||!c||c.type!=='cubic-bezier'||!(c.control_points instanceof Array)||c.control_points.length!==4)throw Error('动效时长或曲线无效');
   for(j=0;j<4;j++)if(!num(c.control_points[j],0,1))throw Error('曲线控制点超出范围');
   if(e.type==='blur'&&(!num(p.x_px,-100000,100000)||!num(p.y_px,-100000,100000)||Math.sqrt(p.x_px*p.x_px+p.y_px*p.y_px)>1000))throw Error('原生定向模糊长度上限为 1000 像素，不能静默截短');
   if(e.type==='flash'&&(!num(p.exposure_ev,-20,20)||!num(p.offset,-1,1)||(p.offset_mode!=='linear-add'&&p.offset_mode!=='white-mix-srgb')||(p.offset_mode==='white-mix-srgb'&&p.offset<0)))throw Error('闪光参数或兼容模式无效');
   out.push(e);
  }
  return out;
 }
 function fields(e){return ['duration_frames','x1','y1','x2','y2'].concat(e.type==='blur'?['x_px','y_px']:['exposure_ev','offset']);}
 function name(i,k){return 'YTPMV_P'+(i+1)+'_'+k;}
 function value(e,k,j){return j>=1&&j<=4?e.params.curve.control_points[j-1]:e.params[k];}
 function sample(e,elapsed){var p=e.params,g=elapsed===null?0:1-G.bezier(elapsed/p.duration_frames,p.curve.control_points);return e.type==='blur'?{angle:90+Math.atan2(p.y_px,p.x_px)*180/Math.PI,length:Math.sqrt(p.x_px*p.x_px+p.y_px*p.y_px)*g}:{ev:p.exposure_ev*g,offset:p.offset*g};}
 // Exact IDs only. Never instantiate effects by fuzzy display-name matching.
 function allowed(id){return id==='ADBE Motion Blur'||id==='ADBE Exposure2'||id==='ADBE Tint'||id==='ADBE Slider Control';}
 var api={prepare:prepare,fields:fields,name:name,value:value,sample:sample,allowed:allowed};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVPixelCore=api;
})(this);

var YTPMVPixelCore=this.YTPMVPixelCore;

// pixel-effects-expressions.js
(function(root){
 var E=typeof module==='object'&&module.exports?require('./expressions.js'):root.YTPMVExpressions;
 var G=typeof module==='object'&&module.exports?require('./effects-core.js'):root.YTPMVEffectCore;
 var P=typeof module==='object'&&module.exports?require('./pixel-effects-core.js'):root.YTPMVPixelCore;
 function parameter(i,e,kind){
  P.prepare([e]);var prefix=P.name(i,''),text=E.eventPrelude()+'\n'+G.bezier.toString()+'\nvar c=role(thisComp,"ytpmv:material-motion:1");\n';
  text+='function read(k){var v=Number(c.effect("'+prefix+'"+k)(1));if(!isFinite(v))throw Error("像素参数非有限值");return v;}\n';
  text+='var d=read("duration_frames"),cp=[read("x1"),read("y1"),read("x2"),read("y2")];if(d<1||d>100000||Math.floor(d)!==d)throw Error("像素时长或曲线无效");for(var ci=0;ci<4;ci++){if(cp[ci]<0||cp[ci]>1)throw Error("像素曲线无效");}\nvar gain=event?1-bezier((frame-Math.round(event.time*p.fps))/d,cp):0;\n';
  if(e.type==='blur'){
   text+='var x=read("x_px"),y=read("y_px"),len=Math.sqrt(x*x+y*y);if(len>1000)throw Error("原生定向模糊长度上限为 1000 像素");\n';
   return text+(kind==='angle'?'90+Math.atan2(y,x)*180/Math.PI;':'len*gain;');
  }
  text+='var ev=read("exposure_ev"),off=read("offset");if(ev< -20||ev>20||off<'+(e.params.offset_mode==='white-mix-srgb'?'0':'-1')+'||off>1)throw Error("闪光参数超出范围");\n';
  if(kind==='ev')return text+'ev*gain;';
  if(kind==='tint')return text+'100*off*gain;';
  return text+'off*gain;';
 }
 var api={parameter:parameter};if(typeof module==='object'&&module.exports)module.exports=api;else root.YTPMVPixelExpressions=api;
})(this);

var YTPMVPixelExpressions=this.YTPMVPixelExpressions;

// pixel-effects.jsxinc
/* Install native pixel effects on source content, before spatial transforms/matte. */
var YTPMVPixelEffects=(function(){
 function apply(outer,entries){
  YTPMVAE.checkHost();entries=YTPMVPixelCore.prepare(entries);
  if(!(outer instanceof AVLayer)||!(outer.source instanceof CompItem))throw Error('需要阶段 C 连续实例');
  var comp=outer.source,ev=YTPMVEvents.role(comp,'ytpmv:events:1');if(ev.comment.indexOf('ytpmv:binding:1|')!==0)throw Error('请先绑定 MIDI');
  YTPMVEvents.inspect(outer,JSON.parse(ev.comment.substring(16)).packet);
  var content=YTPMVEvents.role(comp,'ytpmv:spatial-content:1'),control=YTPMVEvents.role(comp,'ytpmv:material-motion:1'),parade=content.property('ADBE Effect Parade'),comment=content.comment,i,j;
  if(comment.indexOf('ytpmv:pixels:1|')===0)throw Error('素材已有像素效果；停止覆盖手工修改');
  for(i=1;i<=parade.numProperties;i++){var existing=parade.property(i);if(existing.matchName!=='ADBE Geometry2'||(existing.name!=='YTPMV_显示控制'&&existing.name!=='YTPMV_不透明度动效'))throw Error('素材已有像素效果；停止覆盖手工修改');}
  if(app.project.bitsPerChannel!==8||app.project.workingSpace!=='None'||app.project.linearizeWorkingSpace)throw Error('当前原生像素映射只验证了 8 bpc、工作空间 None；请先核对色彩设置，不自动修改工程');
  for(i=0;i<entries.length;i++){var fields=YTPMVPixelCore.fields(entries[i]);for(j=0;j<fields.length;j++)if(control.property('ADBE Effect Parade').property(YTPMVPixelCore.name(i,fields[j])))throw Error('像素控件名称冲突');}
  var added=[];
  function add(layer,id,name){if(!YTPMVPixelCore.allowed(id))throw Error('不在原生效果白名单：'+id);var p=layer.property('ADBE Effect Parade');if(!p.canAddProperty(id))throw Error('缺少 AE 原生效果：'+id);var f=p.addProperty(id);f.name=name;added.push({layer:layer,name:name});return f;}
  function expr(f,id,text){var p=f.property(id);if(!p||!p.canSetExpression)throw Error('AE 原生参数不兼容：'+id);p.expression=text;if(p.expressionError)throw Error(p.expressionError);}
  YTPMVAE.beginUndo('YTPMV Pixel Effects');
  try{
   for(i=0;i<entries.length;i++){
    var e=entries[i],fields=YTPMVPixelCore.fields(e);
    for(j=0;j<fields.length;j++)add(control,'ADBE Slider Control',YTPMVPixelCore.name(i,fields[j])).property(1).setValue(YTPMVPixelCore.value(e,fields[j],j));
    var f;
    if(e.type==='blur'){
     f=add(content,'ADBE Motion Blur','YTPMV_P'+(i+1)+' 定向模糊');
     expr(f,'ADBE Motion Blur-0001',YTPMVPixelExpressions.parameter(i,e,'angle'));expr(f,'ADBE Motion Blur-0002',YTPMVPixelExpressions.parameter(i,e,'length'));
    }else{
     f=add(content,'ADBE Exposure2','YTPMV_P'+(i+1)+' 曝光度');f.property('ADBE Exposure2-0022').setValue(0);
     expr(f,'ADBE Exposure2-0003',YTPMVPixelExpressions.parameter(i,e,'ev'));
     if(e.params.offset_mode==='linear-add')expr(f,'ADBE Exposure2-0004',YTPMVPixelExpressions.parameter(i,e,'offset'));
     else{
      f=add(content,'ADBE Tint','YTPMV_P'+(i+1)+' 旧版白色混合');f.property('ADBE Tint-0001').setValue([1,1,1,1]);f.property('ADBE Tint-0002').setValue([1,1,1,1]);expr(f,'ADBE Tint-0003',YTPMVPixelExpressions.parameter(i,e,'tint'));
     }
    }
   }
   var visibility=content.property('ADBE Effect Parade').property('YTPMV_显示控制');if(visibility)visibility.moveTo(content.property('ADBE Effect Parade').numProperties);
   content.comment='ytpmv:pixels:1|'+JSON.stringify({previousComment:comment,entries:entries,renderer:'ae-native',blurEdges:'native-transparent',color:'8bpc-none',webPixelIdentity:false});
   return {content:content,control:control};
  }catch(e){for(i=added.length-1;i>=0;i--){var p=added[i].layer.property('ADBE Effect Parade').property(added[i].name);if(p)p.remove();}content.comment=comment;throw e;}finally{YTPMVAE.endUndo();}
 }
 return {apply:apply};
})();


// import-core.js
/* ES3 import planning shared by Node and AE. */
(function(root){
 var node=typeof module==='object'&&module.exports;
 var G=node?require('./effects-core.js'):root.YTPMVEffectCore,P=node?require('./pixel-effects-core.js'):root.YTPMVPixelCore,S=node?require('./spatial-core.js'):root.YTPMVSpatialCore;
 var Grid=node?require('../project-timing.js'):root.ProjectTiming;
 function num(v,a,b){return typeof v==='number'&&isFinite(v)&&v>=a&&v<=b;}
 function integer(v,a,b){return num(v,a,b)&&Math.floor(v)===v;}
 function keys(v,allowed,label){if(!v||typeof v!=='object'||v instanceof Array)throw Error(label+' 缺失');for(var k in v)if(v.hasOwnProperty(k)&&('|'+allowed+'|').indexOf('|'+k+'|')<0)throw Error(label+' 未知字段：'+k);}
 function stack(entries,pixels){
  if(!(entries instanceof Array)||entries.length>32)throw Error('需要最多 32 项的明确动效列表');var geometry=[],pixel=[],ids={};
  for(var i=0;i<entries.length;i++){var e=entries[i];keys(e,'id|type|params','动效');if(typeof e.id!=='string'||!e.id||ids.hasOwnProperty('$'+e.id))throw Error('动效 ID 重复或缺失');ids['$'+e.id]=true;
   var fields='duration_frames|curve',t=e.type;
   if(t==='scale')fields+='|start|end|y_start|y_end|locked';else if(t==='opacity')fields+='|start|end';else if(t==='translate')fields+='|x_start_px|x_end_px|y_start_px|y_end_px|mode';else if(t==='rotate')fields+='|start_deg|end_deg';else if(t==='shake')fields+='|amplitude_px|frequency_hz|seed';else if(t==='blur'&&pixels)fields+='|x_px|y_px';else if(t==='flash'&&pixels)fields+='|exposure_ev|offset|offset_mode';else throw Error('不支持的动效：'+t);
   keys(e.params,fields,'动效参数');keys(e.params.curve,'type|id|name|control_points','曲线');if(t==='blur'||t==='flash')pixel.push(e);else geometry.push(e);
  }G.prepare(geometry);P.prepare(pixel);return {geometry:geometry,pixels:pixel};
 }
 function scene(s,fps){keys(s,'width|height|durationFrames|autoFrame|durationMode','场景');if((fps!==30&&fps!==60)||!integer(s.width,4,30000)||!integer(s.height,4,30000)||!integer(s.durationFrames,1,fps*10800)||(s.durationMode!==undefined&&s.durationMode!=='manual'&&s.durationMode!=='audio')||(s.autoFrame!==undefined&&s.autoFrame!=='reject'&&s.autoFrame!=='source-rectangle'))throw Error('场景尺寸、时长或 auto 框策略无效');return s;}
 function supportedVersion(n){return integer(n,28,40);}
 function singleTrack(c){
  if(c.schema_version>=35){
   // AE 2021 ExtendScript associates chained ternaries differently from Node.
   var rule='ordered-boolean-stack-exclusive-motion';
   if(c.schema_version>=39)rule='ordered-boolean-stack-frame-offset-pivots';
   else if(c.schema_version<=36)rule='two-geometric-operands-then-boolean-then-frame-motion';
   if(!c.semantics||c.semantics.compound_frame!==rule)throw Error('组合框配置语义无效');
  }
  for(var i=0;i<(c.materials||[]).length;i++){
   var setting=c.materials[i].settings,compound=setting&&setting.compound_frame;
   if(compound!==undefined&&(!compound||c.schema_version<35||((c.schema_version>=37)!==(compound.parts instanceof Array))))throw Error('形状列表与配置版本不匹配');
   if(compound&&(c.schema_version>=39?(compound.pivot_mode!=='frame-offset'&&compound.pivot_mode!=='shape-center'):compound.pivot_mode!==undefined))throw Error('形状锚点与配置版本不匹配');
  }
  if(c.schema_version!==32&&c.schema_version!==34&&c.schema_version!==36&&c.schema_version!==38&&c.schema_version!==40){if(c.export_scope!==undefined)throw Error('单轨配置需要单轨格式');return false;}
  var m=c.materials,p=c.preview;
  if(c.export_scope!=='single-track'||!m||m.length!==1||!p||p.audio_source||p.audio_offset_frames!==0||!p.midi_sources||p.midi_sources.length!==1||!m[0].settings.preview_midi||p.midi_sources[0].id!==m[0].settings.preview_midi.file_id)throw Error('单轨配置范围或 MIDI 绑定无效');
  return true;
 }
 function audioDurationFrames(seconds,fps,offset){if(!num(seconds,.000000001,10800)||(fps!==30&&fps!==60)||!integer(offset,-648000,648000))throw Error('无法读取有效的项目音频时长或偏移');var frames=Math.ceil(seconds*fps-1e-7)+offset;if(frames<1)throw Error('音频结束位置不在时间轴内，请调整音频偏移');if(frames>fps*10800)throw Error('音频结束位置超过 AE 三小时上限');return frames;}
 function options(s){keys(s.flip,'enabled|vertical_enabled|four_step_enabled|first_note|mode','翻转');keys(s.rotation,'enabled|angle_deg|first_note|mode','旋转');var f=s.flip,r=s.rotation;for(var i=0;i<3;i++)if(typeof f[['enabled','vertical_enabled','four_step_enabled'][i]]!=='boolean')throw Error('翻转开关无效');if(f.first_note!=='original'||f.mode!=='alternate-on-note-on'||typeof r.enabled!=='boolean'||!num(r.angle_deg,-360000,360000)||r.first_note!=='original'||r.mode!=='accumulate-on-note-on')throw Error('逐音选项无效');return {horizontal:f.enabled,vertical:f.vertical_enabled,four:f.four_step_enabled,rotate:r.enabled,angle:r.angle_deg};}
 function eventFrame(s){
  var f=s.frame_effect;
  if(!s.compound_frame||s.compound_frame.motion_mode!=='individual')return f;
  var quiet=JSON.parse(JSON.stringify(f));quiet.flip.enabled=quiet.flip.vertical_enabled=quiet.flip.four_step_enabled=quiet.rotation.enabled=false;
  return quiet;
 }
 function material(m,sc,fps){
  if(!m||typeof m.id!=='string'||!m.id||!m.source)throw Error('素材标识或来源信息缺失');
  var label='素材“'+((m.settings&&m.settings.name)||m.source.filename||m.id)+'”';
  if(m.source.kind!=='video'&&m.source.kind!=='image')throw Error(label+'类型不受支持：'+m.source.kind);
  if(!integer(m.source.width,4,30000)||!integer(m.source.height,4,30000))throw Error(label+'的配置缺少有效宽高（4–30000 像素）；请在动效台关联原文件后重新导出');
  if(m.source.kind==='video'&&!num(m.source.duration_seconds,.000001,10800))throw Error(label+'的配置缺少有效视频时长；请在动效台关联原视频后重新导出');
  var s=m.settings;keys(s,'name|notes|track|scale|translate|effect_type|fit|flip|rotation|playback|material_offset_frames|geometry|frame_effect|compound_frame|effects|preview_midi|unsupported_effects','素材设置');
  if(typeof s.name!=='string'||!s.name||!integer(s.material_offset_frames,-648000,648000))throw Error('素材名称或偏移无效');keys(s.preview_midi,'file_id|track_index|channel','MIDI 绑定');var f=s.frame_effect;keys(f,'effect_type|scale|translate|flip|rotation|effects|unsupported_effects','框动效');
  if((s.unsupported_effects&&s.unsupported_effects.length)||(f.unsupported_effects&&f.unsupported_effects.length))throw Error('存在未支持的动效，不能跳过');
  var a=stack(s.effects,true),b=stack(f.effects,false),g=JSON.parse(JSON.stringify(s.geometry));options(s);options(f);
  keys(g,'coordinate_space|anchor|transform|frame|options_pivot','几何');keys(g.transform,'position_px|rotation_deg|scale','静态变换');keys(g.frame,'mode|shape|units|center|anchor|width_px|height_px|radius_px|points|outer_radius_px|inner_radius_px|round_corners_px|rotation_deg|stroke|aspect|locked|ratio','素材框');keys(g.frame.stroke,'width_px|alignment|scale_with_frame|color','描边');keys(g.frame.stroke.color,'mode|gray|hsv','描边颜色');
  if(g.frame.mode==='auto'){g.frame.mode='custom';g.frame.shape='rectangle';g.frame.width_px=m.source.width;g.frame.height_px=m.source.height;g.frame.radius_px=0;}
  var compound=null;
  if(s.compound_frame){
   var compoundCore=node?require('./compound-core.js'):root.YTPMVCompoundCore;
   compound=compoundCore.prepare(s,m.source.width,m.source.height,api,S,G);
   if(compound.mode==='individual')b.geometry=[];
  }
  var canvas=null;
  if(!compound){
   var p=S.prepare(m.source.width,m.source.height,g,null,null),env=G.envelope(b.geometry),anchor=p.frameAnchor,rect=p.rect;
   var radius=Math.sqrt(Math.pow(Math.abs(m.source.width/2-anchor[0])+rect.w/2,2)+Math.pow(Math.abs(m.source.height/2-anchor[1])+rect.h/2,2))*env.scale+Math.sqrt(env.x*env.x+env.y*env.y)+2*g.frame.stroke.width_px*Math.max(1,env.scale)+4;
   canvas=[2*Math.ceil(Math.abs(anchor[0]-m.source.width/2)+radius),2*Math.ceil(Math.abs(anchor[1]-m.source.height/2)+radius)];if(g.options_pivot==='frame-center'){var bound=2*Math.ceil(radius+Math.sqrt(Math.pow(anchor[0]-m.source.width/2,2)+Math.pow(anchor[1]-m.source.height/2,2)));canvas=[bound,bound];}S.prepare(m.source.width,m.source.height,g,null,null,canvas);
  }
  var t=s.playback;
  if(m.source.kind==='image'){
   // Images have no media clock. Preserve JSON, but build a static full-duration source.
   if(t.time_unit==='project-frames'){keys(t,'restart_on_note|end_behavior|alternate_direction|rate|time_unit|start_frame|end_frame','图片播放设置');Grid.valid(t);}
   else if(t.time_unit==='source-seconds'){keys(t,'restart_on_note|end_behavior|alternate_direction|rate|time_unit|start_seconds|end_seconds|frame_display','图片播放设置');if(!num(t.start_seconds,0,10800)||(t.end_seconds!==null&&!num(t.end_seconds,t.start_seconds,10800))||!num(Math.abs(t.rate),.1,8))throw Error(label+'的播放设置无效');}
   else throw Error(label+'的播放单位无效');
   if(t.restart_on_note!==true||(t.end_behavior!=='freeze'&&t.end_behavior!=='hide')||typeof t.alternate_direction!=='boolean')throw Error(label+'的播放设置无效');
   return {compound:compound,geometry:g,canvas:canvas,material:a.geometry,frame:b.geometry,pixels:a.pixels,time:{still:true,grid:true,startFrame:0,endFrame:0,sourceFps:fps,rate:1,fps:fps,duration:sc.durationFrames/fps,events:[],alternate:false,hide:false}};
  }
  if(t.time_unit==='project-frames'){
   keys(t,'restart_on_note|end_behavior|alternate_direction|rate|time_unit|start_frame|end_frame','素材项目帧');
   if(t.restart_on_note!==true||(t.end_behavior!=='freeze'&&t.end_behavior!=='hide')||typeof t.alternate_direction!=='boolean')throw Error('素材播放选项无效');
   if(m.source.frame_rate_mode!=='cfr'||!num(m.source.nominal_frame_rate,.001,1000))throw Error('素材“'+s.name+'”尚无可用的固定帧率信息；变帧率视频请先转为固定帧率，再在动效台关联并导出，以保证 AE 与网页逐帧一致。');
   var range=Grid.bounds(t,m.source.duration_seconds,fps);
   return {compound:compound,geometry:g,canvas:canvas,material:a.geometry,frame:b.geometry,pixels:a.pixels,time:{grid:true,startFrame:range.start,endFrame:range.end,sourceFps:m.source.nominal_frame_rate,rate:t.rate,fps:fps,duration:sc.durationFrames/fps,events:[],alternate:t.alternate_direction,hide:t.end_behavior==='hide'}};
  }
  keys(t,'restart_on_note|end_behavior|alternate_direction|rate|time_unit|start_seconds|end_seconds|frame_display','素材时间');
  if(t.time_unit!=='source-seconds'||t.restart_on_note!==true||(t.end_behavior!=='freeze'&&t.end_behavior!=='hide')||typeof t.alternate_direction!=='boolean'||(t.frame_display!=='source'&&t.frame_display!=='project')||!num(t.start_seconds,0,m.source.duration_seconds)||typeof t.rate!=='number'||!num(Math.abs(t.rate),.1,8)||Math.abs(t.rate*100-Math.round(t.rate*100))>1e-7)throw Error('素材时间参数无效');
  var end=t.end_seconds===null?m.source.duration_seconds:t.end_seconds;if(!num(end,t.start_seconds,Infinity))throw Error('素材“'+s.name+'”选段无效：起点 '+t.start_seconds+' 秒，终点 '+end+' 秒，视频长 '+m.source.duration_seconds+' 秒；终点不能早于起点，且起止值须为有效秒数。');
  end=Math.min(end,m.source.duration_seconds);
  return {compound:compound,geometry:g,canvas:canvas,material:a.geometry,frame:b.geometry,pixels:a.pixels,time:{start:t.start_seconds,end:end,rate:t.rate,fps:fps,duration:sc.durationFrames/fps,events:[],alternate:t.alternate_direction,hide:t.end_behavior==='hide'}};
 }
 var api={eventFrame:eventFrame,supportedVersion:supportedVersion,singleTrack:singleTrack,keys:keys,scene:scene,audioDurationFrames:audioDurationFrames,material:material,stack:stack,options:options};if(node)module.exports=api;else root.YTPMVImportCore=api;
})(this);

var YTPMVImportCore=this.YTPMVImportCore;

// import.jsxinc
/* Additive AE import transaction. Never resets or saves the user's project. */
var YTPMVImporter=(function(){
 function identity(){return {scale:1,mirror:1,mirrorY:1,rotation:0,translateX:0,translateY:0};}
 function resourceMap(bundle){var map={};for(var i=0;i<bundle.resources.length;i++){var r=bundle.resources[i];if(!r||typeof r.id!=='string'||!r.id||map.hasOwnProperty('$'+r.id)||typeof r.path!=='string'||!r.path)throw Error('资源清单无效');map['$'+r.id]=r;}return map;}
 function fileCheck(r){var f=new File(r.path);if(!f.exists)throw Error("文件不存在，请手动指定："+r.path);return f;}
 function same(a,b,fields){if(!a||!b)return false;for(var i=0;i<fields.length;i++)if(a[fields[i]]!==b[fields[i]])return false;return true;}
 function preflight(b){
  YTPMVAE.checkHost();if(!b||b.format!=='ytpmv-ae-import'||b.version!==1||typeof b.id!=='string'||!b.id||!b.source||!b.source.configuration||!b.appearance||b.appearance.pixelRenderer!=='ae-native'||b.appearance.blurEdges!=='native-transparent'||b.appearance.exposure!=='native-including-strong-exposure')throw Error('不是当前支持的 AE 导入包');
  var c=b.source.configuration;if(c.format!=='ytpmv-material-effects'||!YTPMVImportCore.supportedVersion(c.schema_version)||!c.materials||!b.materials||c.materials.length!==b.materials.length||!c.materials.length||c.materials.length>500||!b.resources||b.resources.length>1001)throw Error('配置版本或素材清单不匹配');YTPMVImportCore.singleTrack(c);YTPMVImportCore.scene(b.scene,c.fps);
  var semantics={trigger:'note-on',retrigger:'restart-selected-effects-on-both-layers',chords:'one-trigger-per-project-frame-per-material',window:'independent-animated-mask',pre_note:'virtual-note-minus-one-at-effect-end;clip-forward-terminal;four-step-phase-3'};for(var k in semantics)if(semantics.hasOwnProperty(k)&&(!c.semantics||c.semantics[k]!==semantics[k]))throw Error('不支持的配置语义：'+k);
  for(var i=1;i<=app.project.numItems;i++)if(app.project.item(i).comment==='ytpmv:import:1|'+b.id)throw Error('此导入包已存在，不覆盖已编辑工程');
  var resources=resourceMap(b),plans=[],seen={},hasPixels=false;for(var k in resources)if(resources.hasOwnProperty(k))fileCheck(resources[k]);
  for(var i=0;i<c.materials.length;i++){var m=c.materials[i],entry=b.materials[i];if(m.settings.playback.time_unit!==(c.schema_version>=29?'project-frames':'source-seconds'))throw Error('配置版本与选段单位不匹配');if(c.schema_version>=31&&m.settings.geometry.options_pivot!=='frame-center')throw Error('缺少框中心动效选项规则');var p=YTPMVImportCore.material(m,b.scene,c.fps);if(seen.hasOwnProperty('$'+m.id)||entry.id!==m.id||!resources.hasOwnProperty('$'+entry.resourceId)||!resources.hasOwnProperty('$'+entry.midiResourceId))throw Error('素材/资源关联无效');seen['$'+m.id]=true;
   var packet=entry.packet,binding=m.settings.preview_midi;if(!packet||!binding||packet.fps!==c.fps||packet.materialOffsetFrames!==m.settings.material_offset_frames||!same(packet.binding,binding,['file_id','track_index','channel'])||!same(packet.options.material,YTPMVImportCore.options(m.settings),['horizontal','vertical','four','rotate','angle'])||!same(packet.options.frame,YTPMVImportCore.options(YTPMVImportCore.eventFrame(m.settings)),['horizontal','vertical','four','rotate','angle']))throw Error('MIDI 包与配置不匹配');
   if(!(packet.frames instanceof Array)||packet.frames.length>50000)throw Error('MIDI 事件清单无效');for(var j=0;j<packet.frames.length;j++){var n=packet.frames[j];if(typeof n!=='number'||!isFinite(n)||Math.floor(n)!==n||n/c.fps<=-10800||n/c.fps>10800||(j&&n<=packet.frames[j-1]))throw Error('MIDI 事件时间无效');}
   plans.push(p);if(p.pixels.length)hasPixels=true;
  }
  if(hasPixels&&(app.project.bitsPerChannel!==8||app.project.workingSpace!=='None'||app.project.linearizeWorkingSpace))throw Error('含原生像素效果的导入暂只验收 8 bpc / None，不自动改工程色彩设置');
  if(!c.preview||typeof c.preview.audio_offset_frames!=='number'||Math.floor(c.preview.audio_offset_frames)!==c.preview.audio_offset_frames||Math.abs(c.preview.audio_offset_frames)>648000)throw Error('音频偏移无效');
  if(c.preview.audio_source){if(!b.audio||!resources.hasOwnProperty('$'+b.audio.resourceId)||b.audio.offsetFrames!==c.preview.audio_offset_frames)throw Error('音频关联缺失');}else if(b.audio)throw Error('意外的音频关联');if(b.scene.durationMode==='audio'&&!b.audio)throw Error('请关联项目音频，或将总合成时长改为手动设置');
  return {config:c,plans:plans,resources:resources,text:manifestText(b)};
 }
 function manifestText(b){var text=JSON.stringify(b).replace(/[^\x00-\x7F]/g,function(ch){return "\\u"+("0000"+ch.charCodeAt(0).toString(16)).slice(-4);});if(text.length>20000000)throw Error('导入包过大');return text;}
 function embed(main,text){var layer=main.layers.addNull(main.duration);layer.name='导入记录';layer.guideLayer=true;layer.shy=true;layer.enabled=false;layer.comment='ytpmv:import-manifest:1';var m=layer.property('ADBE Marker');for(var n=0;n<text.length;n+=3000)m.setValueAtTime(-10799+(n/3000)/main.frameRate,new MarkerValue(text.substring(n,n+3000)));main.hideShyLayers=true;}
 function read(main){var found=null;for(var i=1;i<=main.numLayers;i++)if(main.layer(i).comment==='ytpmv:import-manifest:1'){if(found)throw Error('重复导入记录');found=main.layer(i);}if(!found)throw Error('没有导入记录');var m=found.property('ADBE Marker'),s='';for(var i=1;i<=m.numKeys;i++)s+=m.keyValue(i).comment;return JSON.parse(s);}
 function rollback(before){var errors=[],i,p;for(p=0;p<3;p++)for(i=app.project.numItems;i>=1;i--){var item=app.project.item(i);if(before.hasOwnProperty('$'+item.id))continue;var yes=(p===0&&item instanceof CompItem)||(p===1&&item instanceof FootageItem)||(p===2&&item instanceof FolderItem);if(yes){try{item.remove();}catch(e){errors.push(String(e));}}}return errors;}
 function planForFootage(material,scene,fps,source){var m=JSON.parse(JSON.stringify(material));if(m.source.kind==='video'&&m.settings.playback.time_unit==='project-frames'&&Math.abs(source.frameRate-m.source.nominal_frame_rate)>.01)m.source.nominal_frame_rate=source.frameRate;m.source.width=source.width;m.source.height=source.height;m.source.duration_seconds=source.duration;return YTPMVImportCore.material(m,scene,fps);}
 function instanceNames(){
  var used={},next=1;
  function collect(name){used['$'+name]=true;}
  // Display names are for navigation; persisted instance numbers survive renames.
  for(var i=1;i<=app.project.numItems;i++){
   var item=app.project.item(i);collect(item.name);
   if(item instanceof CompItem)for(var j=1;j<=item.numLayers;j++){
    var layer=item.layer(j);collect(layer.name);
    if(layer.comment.indexOf('ytpmv:material:1|')===0){
     try{var n=JSON.parse(layer.comment.substring('ytpmv:material:1|'.length)).instanceNumber;
      if(typeof n==='number'&&isFinite(n)&&n>=1&&Math.floor(n)===n)next=Math.max(next,n+1);
     }catch(ignored){}
    }
   }
  }
  return function(name){
   var n,label;
   do{n=next++;label=('000'+n).slice(-Math.max(3,String(n).length))+'-'+String(name).replace(/\s*·\s*/g,'-');}
   while(used['$'+label]||used['$素材处理-'+label]||used['$动效-'+label]);
   collect(label);collect('素材处理-'+label);collect('动效-'+label);
   return {number:n,label:label};
  };
 }
 function targetScene(target,fps){
  var found=false;if(app.project&&target instanceof CompItem)for(var i=1;i<=app.project.numItems;i++)if(app.project.item(i)===target){found=true;break;}
  if(!found)throw Error('请先打开或选择要追加轨道的现有合成');
  if(Math.abs(target.frameRate-fps)>0.000001)throw Error('目标合成帧率为 '+target.frameRate+'，配置为 '+fps+'；请使用相同帧率以保持逐帧对齐');
  if(target.pixelAspect!==1)throw Error('目标合成需要使用方形像素');
  var frames=Math.round(target.duration*fps);if(Math.abs(frames-target.duration*fps)>0.0001)throw Error('目标合成时长未对齐项目帧');
  return YTPMVImportCore.scene({width:target.width,height:target.height,durationFrames:frames,durationMode:'manual'},fps);
 }
 function run(bundle,target,beatOptions){
  if(beatOptions)YTPMVBeatReference.options(beatOptions);
  bundle=JSON.parse(JSON.stringify(bundle));var append=YTPMVImportCore.singleTrack(bundle.source.configuration);
  if(append)bundle.scene=targetScene(target,bundle.source.configuration.fps);else if(target)throw Error('请使用单轨配置追加到现有合成');
  var addedLayers=[],selection=[];if(append)for(var si=1;si<=target.numLayers;si++)selection.push({layer:target.layer(si),selected:target.layer(si).selected});
  var checked=preflight(bundle),c=checked.config,before={},i;for(i=1;i<=app.project.numItems;i++)before['$'+app.project.item(i).id]=true;
  YTPMVAE.beginUndo('YTPMV Import');
  try{
   var folder=app.project.items.addFolder('YTPMV-'+(c.project_name||'导入项目'));folder.comment='ytpmv:import:1|'+bundle.id;
   var mediaFolder=app.project.items.addFolder('源素材');mediaFolder.parentFolder=folder;

   var footage={},tracks=[],allocateName=instanceNames();
   function load(id){if(footage.hasOwnProperty('$'+id))return footage['$'+id];var r=checked.resources['$'+id],f=app.project.importFile(new ImportOptions(fileCheck(r)));f.parentFolder=mediaFolder;f.comment='ytpmv:resource:1|'+JSON.stringify({id:id,path:r.path});footage['$'+id]=f;return f;}
   if(bundle.scene.durationMode==='audio'){var timingAudio=load(bundle.audio.resourceId);if(!timingAudio.hasAudio)throw Error('关联的项目音频没有音轨');bundle.scene.durationFrames=YTPMVImportCore.audioDurationFrames(timingAudio.duration,c.fps,bundle.audio.offsetFrames);YTPMVImportCore.scene(bundle.scene,c.fps);}
   var main=target;if(!append){main=app.project.items.addComp(c.project_name||'YTPMV',bundle.scene.width,bundle.scene.height,1,bundle.scene.durationFrames/c.fps,c.fps);main.motionBlur=false;main.preserveNestedFrameRate=false;main.displayStartTime=0;main.parentFolder=folder;main.comment='ytpmv:import-main:1|'+bundle.id;}
   for(i=0;i<c.materials.length;i++){
    var m=c.materials[i],entry=bundle.materials[i],p=checked.plans[i],source=load(entry.resourceId);
    if(!source.hasVideo||source.pixelAspect!==1)throw Error('请选择 AE 可读取的方形像素图片或视频：'+m.settings.name);if(!!source.mainSource.isStill!==(m.source.kind==='image'))throw Error('素材“'+m.settings.name+'”的关联文件类型与配置不一致；请指定'+(m.source.kind==='image'?'静态图片':'视频'));p=planForFootage(m,bundle.scene,c.fps,source);
    var name=allocateName(m.settings.name),r=YTPMVSpatial.create(source,p.time,p.geometry,identity(),identity(),p.canvas,p.compound);r.folder.parentFolder=folder;r.folder.name=name.label;r.processing.name='素材处理-'+name.label;r.instance.name='动效-'+name.label;
    // Remove only the temporary per-material preview comp, then attach its instance once.
    r.main.remove();var outer=main.layers.add(r.instance);addedLayers.push(outer);outer.startTime=0;outer.inPoint=0;outer.outPoint=main.duration;outer.name=name.label;outer.moveToEnd();outer.comment='ytpmv:material:1|'+JSON.stringify({id:m.id,bundleId:bundle.id,instanceNumber:name.number});outer.audioEnabled=false;
    YTPMVEvents.bind(outer,entry.packet);if(p.compound)YTPMVSpatial.animateParts(r,p.compound);
    YTPMVEffects.apply(outer,p.material,p.frame,p.compound);if(p.pixels.length)YTPMVPixelEffects.apply(outer,p.pixels);tracks.push(outer);if(append)embed(r.instance,manifestText(bundle));
   }
   if(bundle.audio){var audio=load(bundle.audio.resourceId),start=bundle.audio.offsetFrames/c.fps;if(!audio.hasAudio)throw Error('关联音频没有音轨');if(start>=main.duration||start+audio.duration<=0)throw Error('音频偏移后与项目没有交集');var l=main.layers.add(audio);l.name='项目音频';l.comment='ytpmv:audio:1';l.startTime=start;l.inPoint=Math.max(0,start);l.outPoint=Math.min(main.duration,start+audio.duration);l.audioEnabled=true;l.enabled=false;l.moveToEnd();}
   if(!append)embed(main,manifestText(bundle));
   // Include only newly created null sources/folders, never reparent existing items.
   for(i=1;i<=app.project.numItems;i++){var item=app.project.item(i);if(!before.hasOwnProperty('$'+item.id)&&item!==folder&&item.parentFolder===app.project.rootFolder)item.parentFolder=folder;}
   var references=beatOptions?YTPMVBeatReference.add(main,beatOptions,folder):[];
   for(i=0;i<references.length;i++)addedLayers.push(references[i]);
   return {main:main,folder:folder,tracks:tracks,references:references};
  }catch(e){var layerErrors=[];if(append)for(var ai=addedLayers.length-1;ai>=0;ai--){try{addedLayers[ai].remove();}catch(le){layerErrors.push(String(le));}}var failures=rollback(before).concat(layerErrors);if(failures.length)throw Error(String(e)+'；回滚异常：'+failures.join('; '));throw e;}finally{for(var si=0;si<selection.length;si++){try{selection[si].layer.selected=selection[si].selected;}catch(ignored){}}YTPMVAE.endUndo();}
 }
 return {targetScene:targetScene,preflight:preflight,run:run,read:read,planForFootage:planForFootage};
})();




// native-midi.jsxinc
/* ES3 equivalent of midi.js parsing + ae/midi-plan.cjs. Tested against web parser. */
var YTPMVNativeMidi=(function(){
 function parse(bytes){var pos=0,limit=bytes.length,events=0;function need(n){if(pos+n>limit)throw Error('MIDI 数据不完整');}function u8(){need(1);return bytes.charCodeAt(pos++);}function u16(){return u8()*256+u8();}function u32(){return u16()*65536+u16();}function tag(){return String.fromCharCode(u8(),u8(),u8(),u8());}function vlq(){var n=0;for(var i=0;i<4;i++){var b=u8();n=n*128+(b&127);if(!(b&128))return n;}throw Error('MIDI 可变长度整数超过 4 字节');}
 if(tag()!=='MThd')throw Error('请选择标准 MIDI 文件');var header=u32();if(header<6)throw Error('MIDI 文件头无效');need(header);var format=u16(),count=u16(),division=u16();pos+=header-6;if(format>1||!count||(format===0&&count!==1)||!division)throw Error('不支持的 MIDI 格式/时间单位');var ticksPerSecond=null;if(division&32768){var fps=256-(division>>8),sub=division&255;if((fps!==24&&fps!==25&&fps!==29&&fps!==30)||!sub)throw Error('不支持的 SMPTE');ticksPerSecond=(fps===29?30000/1001:fps)*sub;}
 var tracks=[],tempos=[],endTick=0;for(var index=0;index<count;){var type=tag(),size=u32();need(size);var end=pos+size;if(type!=='MTrk'){pos=end;continue;}limit=end;var track={index:index,name:'',notes:[]},tick=0,running=0;
 while(pos<end){if(++events>1000000)throw Error('MIDI 事件过多');tick+=vlq();var status=u8();if(status<128){if(!running)throw Error('MIDI running status 无效');pos--;status=running;}else if(status<240)running=status;else running=0;
 if(status===255){var meta=u8(),len=vlq();need(len);if(meta===3){var raw=bytes.substr(pos,len),encoded='';for(var j=0;j<raw.length;j++)encoded+='%'+('0'+raw.charCodeAt(j).toString(16)).slice(-2);try{track.name=decodeURIComponent(encoded);}catch(e){track.name=raw;}track.name=track.name.replace(/\x00/g,'').replace(/^\s+|\s+$/g,'');}if(meta===81){if(len!==3)throw Error('MIDI 速度长度无效');var us=bytes.charCodeAt(pos)*65536+bytes.charCodeAt(pos+1)*256+bytes.charCodeAt(pos+2);if(!us)throw Error('MIDI 速度不能为零');tempos.push({tick:tick,us:us,order:tempos.length});}pos+=len;if(meta===47){if(len!==0)throw Error('MIDI 结束事件无效');break;}}
 else if(status===240||status===247){len=vlq();need(len);pos+=len;}else if(status<240){var kind=status>>4,channel=status&15,d1=u8(),d2=0;if(kind!==12&&kind!==13)d2=u8();if(d1>127||d2>127)throw Error('MIDI 音符数据无效');if(kind===9&&d2>0)track.notes.push({tick:tick,pitch:d1,velocity:d2,channel:channel});}else throw Error('不支持的 MIDI 系统事件');}
 endTick=Math.max(endTick,tick);pos=end;limit=bytes.length;tracks.push(track);index++;}
 tempos.sort(function(a,b){return a.tick-b.tick||a.order-b.order;});var tempoMap=[{tick:0,seconds:0,us:500000}];for(var i=0;i<tempos.length;i++){var t=tempos[i],last=tempoMap[tempoMap.length-1];if(t.tick===last.tick)last.us=t.us;else tempoMap.push({tick:t.tick,us:t.us,seconds:last.seconds+(t.tick-last.tick)*last.us/(division*1000000)});}
 function seconds(tick){if(ticksPerSecond)return tick/ticksPerSecond;var lo=0,hi=tempoMap.length;while(lo<hi){var mid=(lo+hi)>>1;if(tempoMap[mid].tick<=tick)lo=mid+1;else hi=mid;}var t=tempoMap[lo-1];return t.seconds+(tick-t.tick)*t.us/(division*1000000);}
 for(i=0;i<tracks.length;i++){track=tracks[i];if(!track.name)track.name='轨道 '+(track.index+1);for(j=0;j<track.notes.length;j++)track.notes[j].seconds=seconds(track.notes[j].tick);}return {tempoMap:tempoMap,tracks:tracks,timing:ticksPerSecond?'smpte':'ppq',division:division,duration:seconds(endTick)};}
 function prepare(bytes,input){var m=parse(bytes),b=input.binding;if(!b||b.file_id!==input.fileId||Math.floor(b.track_index)!==b.track_index||b.track_index<0||b.track_index>=m.tracks.length||Math.floor(b.channel)!==b.channel||b.channel< -1||b.channel>15)throw Error('MIDI 分轨/通道无效');var track=m.tracks[b.track_index],frames=[],seen={};for(var i=0;i<track.notes.length;i++){var n=track.notes[i];if(b.channel!==-1&&b.channel!==n.channel)continue;var f=Math.ceil(n.seconds*input.fps-1e-7)+input.materialOffsetFrames;if(f/input.fps<=-10800||f/input.fps>10800)throw Error('MIDI 超出 AE 时间范围');if(!seen.hasOwnProperty('$'+f)){seen['$'+f]=true;frames.push(f);}}if(frames.length>50000)throw Error('MIDI 触发数超过 50000');return {format:'ytpmv-ae-midi',version:1,fps:input.fps,binding:{file_id:b.file_id,track_index:b.track_index,channel:b.channel},source:{filename:input.filename,timing:m.timing,division:m.division,trackName:track.name},materialOffsetFrames:input.materialOffsetFrames,frames:frames,options:{material:YTPMVImportCore.options(input.material),frame:YTPMVImportCore.options(input.frame)}};}
 return {parse:parse,prepare:prepare};
})();


// native-import.jsxinc
/* AE-native file association and package preparation. No shell/runtime dependency. */
var YTPMVNativeImport=(function(){
 function read(file,binary){file=new File(file);if(!file.exists||file.length>20*1024*1024)throw Error('文件不存在或超过 20 MB：'+file.fsName);file.encoding=binary?'BINARY':'UTF-8';if(!file.open('r'))throw Error('无法读取：'+file.fsName);try{return file.read();}finally{file.close();}}
 function load(file){var c=JSON.parse(read(file,false).replace(/^\uFEFF/,''));if(c.format!=='ytpmv-material-effects'||!YTPMVImportCore.supportedVersion(c.schema_version))throw Error('请选择动效台 schema28–40 配置；旧配置请先在动效台打开并重新导出');if(c.materials instanceof Array&&c.materials.length>500)throw Error('配置有 '+c.materials.length+' 份素材，最多支持 500 份，请分批导入。');if(!(c.materials instanceof Array)||!c.materials.length||!c.preview||!(c.preview.midi_sources instanceof Array)||c.preview.midi_sources.length>500||(c.fps!==30&&c.fps!==60))throw Error('配置清单或帧率无效');for(var i=0;i<c.materials.length;i++){if(c.schema_version>=31&&c.materials[i].settings.geometry.options_pivot!=='frame-center')throw Error('缺少框中心动效选项规则');var f=c.materials[i].settings.geometry.frame;if(c.schema_version<30&&(f.shape==='star'||f.round_corners_px>0))throw Error('星形与多边形圆角需要 schema30 配置');}YTPMVImportCore.singleTrack(c);return c;}
 function rows(c){YTPMVImportCore.singleTrack(c);var out=[],seen={};function add(kind,id,source,label){if(typeof id!=='string'||!id||seen.hasOwnProperty(kind+'$'+id)||!source||typeof source.filename!=='string'||!source.filename||/[\\\/]/.test(source.filename))throw Error('资源 ID 或文件名无效');seen[kind+'$'+id]=true;out.push({kind:kind,id:id,source:source,label:label,path:null,status:'未关联',manual:false});}for(var i=0;i<c.materials.length;i++)add('material',c.materials[i].id,c.materials[i].source,c.materials[i].settings.name);for(i=0;i<c.preview.midi_sources.length;i++){var m=c.preview.midi_sources[i];add('midi',m.id,m.source,m.source.filename);}if(c.preview.audio_source)add('audio','audio',c.preview.audio_source,'项目音频');return out;}
 function scan(folder,recursive,progress){var index={},count=0,visited={};function walk(dir,depth){if(depth>32)throw Error('文件夹层级过深');var key='$'+dir.fsName.toLowerCase();if(visited.hasOwnProperty(key))return;visited[key]=true;var files=dir.getFiles();for(var i=0;i<files.length;i++){if(++count>50000)throw Error('目录过大，请选择更具体的素材文件夹');var f=files[i];if(f.alias)continue;if(f instanceof Folder){if(recursive)walk(f,depth+1);}else {var k='$'+File.decode(f.name).toLowerCase();if(!index.hasOwnProperty(k))index[k]=[];index[k].push(f.fsName);}if(progress&&count%200===0)progress('查找文件：'+count);}}walk(folder,0);return index;}
 function match(rows,index){for(var i=0;i<rows.length;i++){var r=rows[i];if(r.manual)continue;var found=index['$'+r.source.filename.toLowerCase()]||[];if(!found.length&&r.path&&new File(r.path).exists)continue;r.path=null;if(found.length===1){r.path=found[0];r.status='已关联';}else r.status=found.length?'重名，请指定':'未找到';}return rows;}
 function record(path){var f=new File(path);if(!f.exists)throw Error("文件不存在，请手动指定："+path);return {path:f.fsName.replace(/\\/g,"/")};}
 function prepare(c,scene,rows,sourceName,progress){YTPMVImportCore.singleTrack(c);YTPMVImportCore.scene(scene,c.fps);var resources=[],cache={},materials=[],midis={},midiBytes={},i;
 for(i=0;i<c.preview.midi_sources.length;i++)midis['$'+c.preview.midi_sources[i].id]=c.preview.midi_sources[i];
 function row(kind,id){for(var j=0;j<rows.length;j++)if(rows[j].kind===kind&&rows[j].id===id){if(!rows[j].path)throw Error('请关联 '+rows[j].label);return rows[j];}throw Error('缺少关联记录：'+id);}
 function resource(r){var key='$'+new File(r.path).fsName.toLowerCase(),v;if(cache.hasOwnProperty(key))v=cache[key];else {v=record(r.path,progress);v.id='resource-'+resources.length;cache[key]=v;resources.push(v);}return v;}
 for(i=0;i<c.materials.length;i++){var m=c.materials[i];YTPMVImportCore.material(m,scene,c.fps);var b=m.settings.preview_midi,entry=b&&midis['$'+b.file_id];if(!entry)throw Error('请设置 MIDI 分轨：'+m.settings.name);var media=resource(row('material',m.id)),mr=row('midi',entry.id),mid=resource(mr),bytes=midiBytes['$'+mid.id];if(bytes===undefined){if(progress)progress('读取 MIDI：'+entry.source.filename);bytes=read(mr.path,true);midiBytes['$'+mid.id]=bytes;}var packet=YTPMVNativeMidi.prepare(bytes,{fps:c.fps,fileId:entry.id,filename:entry.source.filename,binding:b,materialOffsetFrames:m.settings.material_offset_frames,material:m.settings,frame:YTPMVImportCore.eventFrame(m.settings)});materials.push({id:m.id,resourceId:media.id,midiResourceId:mid.id,packet:packet});}
 var audio=null;if(c.preview.audio_source)audio={resourceId:resource(row('audio','audio')).id,offsetFrames:c.preview.audio_offset_frames};
 var text=JSON.stringify(c);return {format:'ytpmv-ae-import',version:1,id:'native-'+new Date().getTime()+'-'+Math.floor(Math.random()*2147483647),source:{name:sourceName,configuration:JSON.parse(text)},scene:scene,resources:resources,materials:materials,audio:audio,appearance:{pixelRenderer:'ae-native',blurEdges:'native-transparent',exposure:'native-including-strong-exposure'},notes:[]};}
 return {read:read,load:load,rows:rows,scan:scan,match:match,record:record,prepare:prepare};
})();



// beat-reference.jsxinc
/* Fixed-tempo reference keys, independent of material/MIDI event import. ES3. */
var YTPMVBeatReference=(function(){
 function mode(values){var counts={},best=null,max=0;for(var i=0;i<values.length;i++){var n=Number(values[i]);if(!isFinite(n)||n<=0)continue;var key='$'+Math.round(n*1000),count=(counts[key]||0)+1;counts[key]=count;}for(i=0;i<values.length;i++){n=Number(values[i]);key='$'+Math.round(n*1000);if(counts[key]>max){max=counts[key];best=Math.round(n*1000)/1000;}}return best;}
 function recommend(rows,cache){var votes=[],seen={},errors=[],read=0;cache=cache||{};for(var i=0;i<rows.length;i++){var r=rows[i];if(r.kind!=='midi'||!r.path)continue;var file=new File(r.path),key='$'+file.fsName.toLowerCase();if(seen[key])continue;seen[key]=true;try{var bpm=cache[key];if(bpm===undefined){var midi=YTPMVNativeMidi.parse(YTPMVNativeImport.read(file,true)),values=[];for(var j=0;j<midi.tempoMap.length;j++)values.push(60000000/midi.tempoMap[j].us);bpm=mode(values);cache[key]=bpm;read++;}if(bpm!==null)votes.push(bpm);}catch(e){errors.push(r.label+': '+e.message);}}return {bpm:mode(votes),files:votes.length,errors:errors,reads:read};}
 function options(value){if(!value||!(value.divisions instanceof Array))throw Error('请选择节拍参考类型');var d=[],seen={};for(var i=0;i<value.divisions.length;i++){var n=value.divisions[i];if(n!==1&&n!==2&&n!==4)throw Error('节拍密度无效');if(!seen[n]){seen[n]=true;d.push(n);}}var bpm=Number(value.bpm);if(!isFinite(bpm)||bpm<=0||bpm>1000)throw Error('BPM 必须大于 0 且不超过 1000');if(!d.length)throw Error('请勾选至少一种节拍参考');return {bpm:bpm,divisions:d};}
 function plan(value,fps,duration){var o=options(value);if(!isFinite(fps)||fps<=0||!isFinite(duration)||duration<=0)throw Error('合成帧率或时长无效');var last=Math.ceil(duration*fps-1e-7),out=[];for(var i=0;i<o.divisions.length;i++){var density=o.divisions[i],step=60*fps/(o.bpm*density),frames=[],values=[],previous=-1,count=Math.ceil(duration*o.bpm*density/60);if(count>50000)throw Error('节拍参考超过 50000 个关键帧，请缩短合成或降低 BPM');for(var k=0;k<count;k++){var frame=Math.ceil(k*step-1e-7);if(frame>=last)break;if(frame===previous)continue;frames.push(frame);values.push(frames.length%2);previous=frame;}out.push({division:density,frames:frames,values:values});}return {bpm:o.bpm,tracks:out};}
 function add(comp,value,folder){var p=plan(value,1/comp.frameDuration,comp.duration),made=[],sources=[],selection=[],names={1:'四分音符 MIDI',2:'八分音符 MIDI',4:'十六分音符 MIDI'};for(var i=1;i<=comp.numLayers;i++)selection.push({layer:comp.layer(i),selected:comp.layer(i).selected});YTPMVAE.beginUndo('YTPMV Beat Reference');try{for(i=0;i<p.tracks.length;i++){var t=p.tracks[i],layer=comp.layers.addNull(comp.duration);made.push(layer);sources.push(layer.source);layer.startTime=0;layer.inPoint=0;layer.outPoint=comp.duration;layer.moveToEnd();var base=names[t.division]+'-'+p.bpm+' BPM',name=base,suffix=2,used=true;while(used){used=false;for(var j=1;j<=comp.numLayers;j++)if(comp.layer(j)!==layer&&comp.layer(j).name===name){used=true;name=base+'-'+suffix++;break;}}layer.name=name;layer.guideLayer=true;layer.comment='ytpmv:beat-reference:1|'+JSON.stringify({bpm:p.bpm,division:t.division,originFrame:0,quantize:'ceil',values:'alternating-hold'});if(folder)layer.source.parentFolder=folder;var fx=layer.property('ADBE Effect Parade').addProperty('ADBE Slider Control');fx.name='节拍';var slider=fx.property('ADBE Slider Control-0001'),times=[];for(j=0;j<t.frames.length;j++)times.push(t.frames[j]*comp.frameDuration);slider.setValuesAtTimes(times,t.values);for(j=1;j<=slider.numKeys;j++)slider.setInterpolationTypeAtKey(j,KeyframeInterpolationType.HOLD,KeyframeInterpolationType.HOLD);slider.selected=true;layer.selected=false;}return made;}catch(e){for(i=made.length-1;i>=0;i--)try{made[i].remove();}catch(ignored){}for(i=sources.length-1;i>=0;i--)try{if(!sources[i].usedIn.length)sources[i].remove();}catch(ignored){}throw e;}finally{for(i=0;i<selection.length;i++)try{selection[i].layer.selected=selection[i].selected;}catch(ignored){}YTPMVAE.endUndo();}}
 function run(target,value,scene){var created=null;options(value);if(target&&!(target instanceof CompItem))throw Error('请选择目标合成');if(!target){var fps=Number(scene.fps);YTPMVImportCore.scene({width:scene.width,height:scene.height,durationFrames:scene.durationFrames,durationMode:"manual"},fps);plan(value,fps,scene.durationFrames/fps);}else plan(value,1/target.frameDuration,target.duration);YTPMVAE.beginUndo('YTPMV Beat Reference');try{if(!target){created=app.project.items.addComp('节拍参考',scene.width,scene.height,1,scene.durationFrames/scene.fps,scene.fps);target=created;}return {main:target,references:add(target,value)};}catch(e){if(created)try{created.remove();}catch(ignored){}throw e;}finally{YTPMVAE.endUndo();}}
 return {mode:mode,recommend:recommend,options:options,plan:plan,add:add,run:run};
})();


// rendered-track.jsxinc
/* Import a rendered track into the selected comp or a new comp. No media re-encoding. */
var YTPMVRenderedTrack=(function(){
 function identify(file){
  var name=File.decode(file.name),directory=file.parent;
  var pair=/^(.+)-(画面|亮度遮罩)\.mp4$/i.exec(name);
  if(pair){
   var color=new File(directory.fsName+'/'+pair[1]+'-画面.mp4');
   var matte=new File(directory.fsName+'/'+pair[1]+'-亮度遮罩.mp4');
   if(!color.exists||!matte.exists)throw Error('请将同名的画面和亮度遮罩 MP4 放在同一文件夹中。');
   return {name:pair[1],color:color,matte:matte};
  }
  var solid=/^(.+)-纯色底\.mp4$/i.exec(name);
  if(solid)return {name:solid[1],color:file};
  var sequence=/^(.+)-(\d+(?:\.\d+)?)fps-(\d{6,})\.png$/i.exec(name);
  if(!sequence)throw Error('请选择动效台导出的 PNG 序列或 MP4 文件，保留原文件名。');
  var prefix=sequence[1]+'-'+sequence[2]+'fps-',fps=Number(sequence[2]);
  if(fps===23.976)fps=24000/1001;
  if(fps===29.97)fps=30000/1001;
  if(fps===59.94)fps=60000/1001;
  var first=new File(directory.fsName+'/'+prefix+'000000.png');
  if(!first.exists||fps<1||fps>120)throw Error('PNG 序列缺少第 0 帧或输出帧率无效。');
  var entries=directory.getFiles(),seen={},count=0;
  for(var i=0;i<entries.length;i++){
   if(!(entries[i] instanceof File))continue;
   var base=File.decode(entries[i].name);
   if(base.slice(0,prefix.length).toLowerCase()!==prefix.toLowerCase())continue;
   var match=/^(\d{6,})\.png$/i.exec(base.slice(prefix.length));
   if(!match)continue;
   var n=Number(match[1]);
   if(seen[n])throw Error('PNG 序列中有重复帧号 '+n+'。');
   seen[n]=true;count++;
  }
  if(!count)throw Error('无法读取 PNG 序列所在目录。');
  for(var j=0;j<count;j++)if(!seen[j])throw Error('PNG 序列缺少第 '+j+' 帧，请补齐后重新导入。');
  return {name:sequence[1],color:first,fps:fps,sequence:count>1,count:count};
 }
 function run(file,target){
  var p=identify(file),items=[],layers=[],selection=[],i;
  if(target&&!(target instanceof CompItem))throw Error('请选择目标合成。');
  if(target)for(i=1;i<=target.numLayers;i++)selection.push({layer:target.layer(i),selected:target.layer(i).selected});
  function load(source,sequence){
   var options=new ImportOptions(source);
   options.sequence=!!sequence;
   var item=app.project.importFile(options);
   items.push(item);
   if(!item.hasVideo)throw Error('没有可用的视频画面。');
   return item;
  }
  function add(item,name,duration){
   var layer=target.layers.add(item);
   layers.push(layer);layer.name=name;layer.moveToEnd();
   layer.startTime=0;layer.inPoint=0;layer.outPoint=Math.min(target.duration,duration);
   layer.selected=false;
   return layer;
  }
  YTPMVAE.beginUndo('YTPMV Rendered Track');
  try{
   var color=load(p.color,p.sequence),mask=null;
   if(p.sequence){
    color.mainSource.conformFrameRate=p.fps;
    if(Math.round(color.duration*color.frameRate)!==p.count)throw Error('AE 识别的 PNG 帧数与文件数量不一致，请检查序列命名。');
   }
   var fps=p.fps||color.frameRate;
   var duration=p.fps&&!p.sequence?1/fps:color.duration;
   if(p.matte){
    mask=load(p.matte,false);
    if(color.width!==mask.width||color.height!==mask.height||Math.abs(mask.frameRate-fps)>.001||
       Math.abs(mask.duration-duration)*fps>.1)throw Error('画面与亮度遮罩的尺寸、帧率或时长不一致。');
   }
   if(!target){
    target=app.project.items.addComp(p.name,color.width,color.height,1,duration,fps);
    items.push(target);
   }
   if(mask)add(mask,p.name+'-亮度遮罩',duration);
   var picture=add(color,p.name,duration);
   if(mask)picture.trackMatteType=TrackMatteType.LUMA;
   return {main:target,layer:picture};
  }catch(error){
   var failed=[];
   for(i=layers.length-1;i>=0;i--)try{layers[i].remove();}catch(e){failed.push(String(e));}
   for(i=items.length-1;i>=0;i--)try{items[i].remove();}catch(e){failed.push(String(e));}
   if(failed.length)throw Error(String(error)+'。回滚失败 '+failed.join(' / '));
   throw error;
  }finally{
   for(i=0;i<selection.length;i++)try{selection[i].layer.selected=selection[i].selected;}catch(ignored){}
   YTPMVAE.endUndo();
  }
 }
 return {identify:identify,run:run};
})();


// direct-ui.jsxinc
/* Direct JSON import dialog. Exposed actions are shared by buttons and host QA. */
var YTPMVDirectUI=(function(){
 function createWindow(){var w=new Window('dialog','四季动效台 · 导入 AE'),config=null,sourceFile=null,rows=[],busy=false,cancelled=false,result=null,manualDuration='3600',targets=[],append=false,bpmEdited=false,bpmCache={};
 w.orientation='column';w.alignChildren='fill';
 var fileGroup=w.add('group'),choose=fileGroup.add('button',undefined,'打开 JSON…'),fileLabel=fileGroup.add('edittext',undefined,'',{readonly:true});fileLabel.characters=40;
 var rendered=fileGroup.add('button',undefined,'导入轨道视频…');
 rendered.helpTip='按下方“加入合成”导入。双 MP4 任选一个即可，PNG 序列自动读取文件名中的帧率。';
 fileLabel.helpTip='选择 JSON 后自动按文件名关联所在目录及子目录；重名或缺失可手动指定。';
 var scene=w.add('panel',undefined,'主合成');scene.orientation='row';scene.alignChildren='center';scene.add('statictext',undefined,'宽');var width=scene.add('edittext',undefined,'1920');width.characters=5;scene.add('statictext',undefined,'高');var height=scene.add('edittext',undefined,'1080');height.characters=5;var durationMode=scene.add('dropdownlist',undefined,['跟随项目音频','手动时长']);durationMode.selection=0;durationMode.helpTip='总合成结束位置跟随项目音频（含偏移），向上取整到项目帧。没有项目音频时可手动指定帧数。';var duration=scene.add('edittext',undefined,'3600');duration.characters=7;duration.enabled=false;duration.helpTip='手动总帧数；跟随音频时在导入过程中自动确定。';durationMode.onChange=function(){duration.enabled=durationMode.selection.index===1;if(duration.enabled)duration.text=manualDuration;else {if(isFinite(Number(duration.text))&&Number(duration.text)>0)manualDuration=duration.text;duration.text='自动';}};var fps=scene.add('statictext',undefined,'— fps');fps.preferredSize.width=52;fps.helpTip='沿用 JSON 的项目帧率，保证动效和 MIDI 帧时序一致。';
 var standaloneFps=scene.add('dropdownlist',undefined,['30 fps','60 fps']);standaloneFps.selection=1;standaloneFps.helpTip='仅用于独立生成时的新建合成；已有合成沿用其帧率。';
 var targetGroup=w.add('group');var targetLabel=targetGroup.add('statictext',undefined,'加入合成');var targetList=targetGroup.add('dropdownlist');targetList.preferredSize.width=500;targetList.helpTip='在图层列表底部新增当前轨道，保留原图层索引；不改现有图层、音频、合成尺寸或时长。MIDI 按合成内部第 0 帧对齐，不从当前播放头开始。';targetGroup.visible=true;
 function populateTargets(){targets=[];targetList.removeAll();var active=app.project.activeItem,index=0;if(!config){targets.push(null);targetList.add('item','新建总合成');}for(var i=1;i<=app.project.numItems;i++){var item=app.project.item(i);if(item instanceof CompItem){if(item===active)index=targets.length;targets.push(item);targetList.add('item',item.name+'  ['+item.id+']  '+item.frameRate+' fps');}}if(targets.length)targetList.selection=index;}
 var list=w.add('listbox',undefined,[],{numberOfColumns:4,showHeaders:true,columnTitles:['类型','名称','关联状态','文件'],columnWidths:[60,140,110,300]});list.preferredSize=[650,250];list.helpTip='关联文件夹包含所有子目录。双击手动指定文件，文件名不同也可以使用；重名不自动选取。';
 var actions=w.add('group'),folder=actions.add('button',undefined,'关联文件夹…'),single=actions.add('button',undefined,'指定文件…'),binding=actions.add('button',undefined,'MIDI 分轨…');binding.helpTip='先选中素材行，再设置 MIDI 文件、轨道和通道。';
 var detail=w.add('edittext',undefined,'',{readonly:true});detail.characters=65;detail.helpTip='当前选中项的完整文件路径。';
 var beats=w.add('panel',undefined,'节拍参考');beats.orientation='column';beats.alignChildren='left';
 var beatRow=beats.add('group'),quarter=beatRow.add('checkbox',undefined,'导入四分音符 MIDI');beatRow.add('statictext',undefined,'BPM');var bpm=beatRow.add('edittext',undefined,'120');bpm.characters=8;bpm.helpTip='三种密度共用 BPM。自动值取已关联独立 MIDI 的 BPM 众数；变速文件先取其速度事件众数。并列取最先出现者，无速度事件按 120。可手动修改。';
 var beatRow2=beats.add('group'),eighth=beatRow2.add('checkbox',undefined,'导入八分音符 MIDI'),sixteenth=beatRow2.add('checkbox',undefined,'导入十六分音符 MIDI');
 beats.helpTip='无需 JSON 也可执行。每种密度建立一个空对象，滑块为 1、0 交替的保持关键帧。从合成内部第 0 帧开始，覆盖合成时长；节拍向上对齐到项目帧，同帧合并，不受播放头或音频偏移影响。';
 function beatOptions(){var divisions=[];if(quarter.value)divisions.push(1);if(eighth.value)divisions.push(2);if(sixteenth.value)divisions.push(4);return divisions.length?{bpm:Number(bpm.text),divisions:divisions}:null;}
 function enableRun(){rendered.enabled=!busy&&!config;run.enabled=!busy&&(!!config||!!beatOptions());}
 function suggestBpm(){if(bpmEdited)return;var suggestion=YTPMVBeatReference.recommend(rows,bpmCache);bpm.text=String(suggestion.bpm===null?120:suggestion.bpm);bpm.helpTip='三种密度共用 BPM；已读取 '+suggestion.files+' 份独立 MIDI，取众数（并列取最先出现）。'+(suggestion.errors.length?' 部分 MIDI 未能读取，可手动输入。':'')+' 手动修改后不会被后续关联覆盖；重新打开 JSON 会重新计算。';}
 quarter.onClick=eighth.onClick=sixteenth.onClick=enableRun;bpm.onChanging=function(){bpmEdited=true;};
 var bottom=w.add('group');var status=bottom.add('statictext',undefined,'打开 JSON，或勾选节拍参考独立导入');status.preferredSize.width=430;var cancel=bottom.add('button',undefined,'关闭',{name:'cancel'}),run=bottom.add('button',undefined,'导入',{name:'ok'});run.enabled=false;
 function update(message){status.text=message;w.update();if(cancelled)throw Error('已取消导入');}
 function refresh(){list.removeAll();var found=0;for(var i=0;i<rows.length;i++){var r=rows[i],kind='素材';if(r.kind==='midi')kind='MIDI';else if(r.kind==='audio')kind='音频';var item=list.add('item',kind);item.subItems[0].text=r.label;item.subItems[1].text=r.status;item.subItems[2].text=r.path?File.decode(new File(r.path).name):r.source.filename;if(r.path)found++;}status.text='已关联 '+found+' / '+rows.length;enableRun();detail.text='';}
 function locked(on){busy=on;rendered.enabled=!on&&!config;choose.enabled=folder.enabled=single.enabled=binding.enabled=scene.enabled=list.enabled=targetGroup.enabled=beats.enabled=!on;enableRun();if(!config)standaloneScene();cancel.text=on?'取消':'关闭';}
 function guard(fn){try{fn();}catch(e){status.text=e.message||String(e);status.helpTip=status.text;alert(status.text);}}
 function open(file){cancelled=false;var next=YTPMVNativeImport.load(file),nextRows=YTPMVNativeImport.rows(next);YTPMVNativeImport.match(nextRows,YTPMVNativeImport.scan(new File(file).parent,true,update));config=next;rows=nextRows;bpmEdited=false;bpmCache={};suggestBpm();standaloneFps.visible=false;scene.enabled=true;durationMode.enabled=true;sourceFile=new File(file);fileLabel.text=sourceFile.fsName;fps.text=config.fps+' fps';manualDuration=String(config.fps*60);duration.text=config.preview.audio_source?'自动':manualDuration;durationMode.selection=config.preview.audio_source?0:1;duration.enabled=!config.preview.audio_source;append=YTPMVImportCore.singleTrack(config);scene.visible=!append;targetGroup.visible=append;targetLabel.text='追加到合成';run.text=append?'追加轨道':'导入';if(append)populateTargets();w.layout.layout(true);refresh();}
 function associate(dir){cancelled=false;YTPMVNativeImport.match(rows,YTPMVNativeImport.scan(dir,true,update));suggestBpm();refresh();var duplicates=[];for(var i=0;i<rows.length;i++)if(rows[i].status==='重名，请指定'){duplicates.push(rows[i].source.filename);if(!list.selection)list.selection=i;}return duplicates;}
 function warnDuplicates(){var names=[];for(var i=0;i<rows.length;i++)if(rows[i].status==='重名，请指定')names.push(rows[i].source.filename);if(names.length)alert('以下文件同名，请选中对应行后点击指定文件：\n'+names.join('\n'));}
 function assign(index,path){if(index<0||index>=rows.length)throw Error('请先选择一行');var f=new File(path);if(!f.exists)throw Error('文件不存在');rows[index].path=f.fsName;rows[index].manual=true;rows[index].status='手动关联';if(File.decode(f.name).toLowerCase()!==rows[index].source.filename.toLowerCase())rows[index].status='手动关联（异名）';bpmCache={};suggestBpm();refresh();list.selection=index;detail.text=f.fsName;}
 function importNow(){var beat=beatOptions();if(!config&&!beat)throw Error('请选择 JSON 或勾选节拍参考');if(beat)YTPMVBeatReference.options(beat);cancelled=false;locked(true);try{if(!config){var destination=targetList.selection?targets[targetList.selection.index]:null;result=YTPMVBeatReference.run(destination,beat,{width:Number(width.text),height:Number(height.text),durationFrames:Number(duration.text),fps:standaloneFps.selection.index===0?30:60});return result;}var target=append&&targetList.selection?targets[targetList.selection.index]:null;var sc=append?YTPMVImporter.targetScene(target,config.fps):{width:Number(width.text),height:Number(height.text),durationFrames:durationMode.selection.index===0?1:Number(duration.text),durationMode:durationMode.selection.index===0?'audio':'manual'};var bundle=YTPMVNativeImport.prepare(config,sc,rows,File.decode(sourceFile.name),update);update(append?'正在追加轨道…':'正在创建 AE 合成…');result=YTPMVImporter.run(bundle,target,beat);return result;}finally{locked(false);}}
 function importRendered(file){
  if(config)throw Error('请重新运行脚本后直接选择轨道视频。');
  var target=targetList.selection?targets[targetList.selection.index]:null;
  locked(true);
  try{return YTPMVRenderedTrack.run(file,target);}finally{locked(false);}
 }
 rendered.onClick=function(){guard(function(){
  var f=File.openDialog('选择动效台导出的轨道视频或 PNG 序列中的一帧','轨道视频:*.mp4;*.png');
  if(!f)return;
  var imported=importRendered(f);w.close(1);imported.main.openInViewer();
 });};
 choose.onClick=function(){guard(function(){var f=File.openDialog('选择动效台 JSON','JSON:*.json');if(f){open(f);warnDuplicates();}});};
 folder.onClick=function(){guard(function(){if(!config)throw Error('请先选择 JSON');var d=Folder.selectDialog('选择素材、MIDI 和音频所在的文件夹',sourceFile.parent);if(d){var duplicates=associate(d);if(duplicates.length)alert('以下文件在文件夹及子文件夹中重名，请选中对应行后点击“指定文件”：\n'+duplicates.join('\n'));}});};
 function pick(){guard(function(){if(!list.selection)throw Error('请先选择一行');var index=list.selection.index,f=File.openDialog('指定 '+rows[index].source.filename);if(f)assign(index,f.fsName);});}single.onClick=pick;list.onDoubleClick=pick;list.onChange=function(){detail.text=list.selection?(rows[list.selection.index].path||''):'';};
 binding.onClick=function(){guard(function(){if(!list.selection||rows[list.selection.index].kind!=='material')throw Error('请先选择素材行');var r=rows[list.selection.index],m=null,midRows=[];for(var i=0;i<config.materials.length;i++)if(config.materials[i].id===r.id)m=config.materials[i];for(i=0;i<rows.length;i++)if(rows[i].kind==='midi')midRows.push(rows[i]);if(!midRows.length)throw Error('配置中没有 MIDI；请在动效台关联 MIDI 并导出配置');var d=new Window('dialog','MIDI 分轨 · '+m.settings.name);d.alignChildren='fill';var names=[];for(i=0;i<midRows.length;i++)names.push(midRows[i].source.filename);var files=d.add('dropdownlist',undefined,names),tracks=d.add('dropdownlist'),channels=d.add('dropdownlist',undefined,['全部通道']);for(i=1;i<=16;i++)channels.add('item','通道 '+i);channels.selection=0;var old=m.settings.preview_midi;files.selection=0;for(i=0;i<midRows.length;i++)if(old&&midRows[i].id===old.file_id)files.selection=i;
 function populate(){tracks.removeAll();var chosen=midRows[files.selection.index];if(!chosen.path)throw Error('请先关联 MIDI 文件：'+chosen.source.filename);var parsed=YTPMVNativeMidi.parse(YTPMVNativeImport.read(chosen.path,true));for(var j=0;j<parsed.tracks.length;j++)tracks.add('item',j+' · '+parsed.tracks[j].name);tracks.selection=0;if(old&&old.file_id===chosen.id&&old.track_index<parsed.tracks.length)tracks.selection=old.track_index;}
 files.onChange=function(){guard(populate);};populate();if(old)channels.selection=old.channel+1;var b=d.add('group');b.add('button',undefined,'取消',{name:'cancel'});var ok=b.add('button',undefined,'确定',{name:'ok'});ok.onClick=function(){if(!tracks.selection)return;m.settings.preview_midi={file_id:midRows[files.selection.index].id,track_index:tracks.selection.index,channel:channels.selection.index-1};d.close(1);};d.show();});};
 run.onClick=function(){guard(function(){var r=importNow();w.close(1);r.main.openInViewer();});};cancel.onClick=function(){if(busy){cancelled=true;status.text='正在取消…';}else w.close(0);};w.onClose=function(){if(busy){cancelled=true;return false;}return true;};
 function standaloneScene(){if(config)return;var chosen=targetList.selection?targets[targetList.selection.index]:null;scene.enabled=!busy&&!chosen;duration.enabled=!busy&&!chosen;durationMode.enabled=false;fps.text=chosen?chosen.frameRate+' fps':'帧率';}
 targetList.onChange=standaloneScene;durationMode.selection=1;duration.enabled=true;populateTargets();standaloneScene();
 w.ytpmv={importRendered:importRendered,open:open,associate:associate,assign:assign,importNow:importNow,rows:function(){return rows;},config:function(){return config;},controls:{quarter:quarter,eighth:eighth,sixteenth:sixteenth,bpm:bpm,standaloneFps:standaloneFps,beats:beats,target:targetList,targetGroup:targetGroup,scene:scene,width:width,height:height,duration:duration,durationMode:durationMode,list:list,run:run,status:status}};return w;
 }return {createWindow:createWindow};
})();

try{if(!app.project)app.newProject();if(app.project.numItems===0)app.project.expressionEngine="javascript-1.0";YTPMVDirectUI.createWindow().show();}catch(e){alert('无法打开四季动效台导入工具：'+e.message);}
})();
