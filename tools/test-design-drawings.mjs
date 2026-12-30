// Isolated vector/A3 export checks; no live service, account or main app boot.
// node tools/test-design-drawings.mjs [--output=DIR] [--pure]
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHarness, testOptions } from './cdp-test-harness.mjs';

const execute = promisify(execFile);
const { buildDrawingSheets, drawingPrintHTML, sectionSegments } = await import(new URL('../design-drawings.js', import.meta.url));
const results = [];
const check = async (name, run) => {
  try { const detail = await run(); results.push({ name, pass: true, detail }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, pass: false, error: error.message }); console.log(`FAIL ${name}: ${error.message}`); }
};
const close = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b}`);
const box = (x0, z0, width, length, y = 3) => [
  { x:x0, y, z:z0 }, { x:x0+width, y, z:z0 },
  { x:x0+width, y, z:z0+length }, { x:x0, y, z:z0+length },
];
const fixture = {
  id: 'REV<&7', revision: 7, date: '30/12/2026',
  title: 'Nhà <img src=x onerror="window.__exportXSS=1"> & "A"',
  status: 'draft', kwp: 1.24, houseAngle: 270, roofAreaM2: 75,
  roofs: [{ id:'roof-1', points:box(-7.5, -2.5, 15, 5) }],
  panels: [
    { id:'p1', label:'<script>window.__exportXSS=1</script>', points:box(-4, -1, 1.134, 2.382, 3.15) },
    { id:'p2', label:'P2 & "B"', points:box(-2.8, -1, 1.134, 2.382, 3.15) },
  ],
  obstacles: [{ type:'hole', points:box(2, -1, 1, 1) }],
  members: [{ id:'M<1', a:{x:-4,y:3.1,z:-1}, b:{x:0,y:3.1,z:-1} }],
  memberRows: [{ id:'M<1', section:{width_mm:40,height_mm:80,thickness_mm:1.8}, lengthM:4, massKg:11.8 }],
};
const sheets = buildDrawingSheets(fixture);
const html = drawingPrintHTML(sheets);

await check('three physical A3 landscape SVG sheets use one revision and measured totals', () => {
  assert.equal(sheets.length, 3);
  sheets.forEach((svg, i) => {
    assert.match(svg, /width="420mm" height="297mm" viewBox="0 0 420 297"/);
    assert.match(svg, new RegExp(`SOL-0${i+1}`));
    assert.ok(svg.includes('REV&lt;&amp;7 / 7'));
    assert.ok(svg.includes('2 tấm · 1.24 kWp'));
    assert.ok(svg.includes('PHƯƠNG ÁN SƠ BỘ'));
  });
  return { pages:sheets.length, revision:fixture.revision, panels:fixture.panels.length };
});
await check('plan symbols represent actual panels, obstacle class and vector elements', () => {
  assert.equal((sheets[0].match(/class="panel"/g) || []).length, 2);
  assert.equal((sheets[0].match(/class="exclusion"/g) || []).length, 1);
  assert.match(sheets[2], /class="member"/);
  sheets.forEach(svg => { assert.match(svg, /<text /); assert.match(svg, /<line /); assert.doesNotMatch(svg, /<image\b|<foreignObject\b|<canvas\b/i); });
});
await check('geometry is drawn at the declared physical scale, not fit without a scale', () => {
  const scale = Number(sheets[0].match(/Tỷ lệ: 1:([0-9]+)/)?.[1]);
  assert.equal(scale, 50);
  const roof = sheets[0].match(/<polygon points="([^"]+)" class="roof"/)[1]
    .split(' ').map(p => p.split(',').map(Number));
  const widthMM = Math.max(...roof.map(p=>p[0])) - Math.min(...roof.map(p=>p[0]));
  const lengthMM = Math.max(...roof.map(p=>p[1])) - Math.min(...roof.map(p=>p[1]));
  close(widthMM, 15*1000/scale); close(lengthMM, 5*1000/scale);
  return { scale, widthMM, lengthMM };
});
await check('user title, IDs and panel labels stay XML text, including script-like input', () => {
  assert.doesNotMatch(html, /<script\b|<img\b|<iframe\b|<foreignObject\b/i);
  assert.ok(html.includes('&lt;img src=x onerror=&quot;window.__exportXSS=1&quot;&gt;'));
  assert.ok(html.includes('&lt;script&gt;window.__exportXSS=1&lt;/script&gt;'));
  assert.ok(html.includes('M&lt;1'));
});
await check('approved wording requires an approval name; drafts remain preliminary', () => {
  const unsigned = buildDrawingSheets({...fixture,status:'approved'});
  assert.ok(unsigned.every(svg => svg.includes('PHƯƠNG ÁN SƠ BỘ')));
  const signed = buildDrawingSheets({...fixture,status:'approved',approval:{name:'Kỹ sư A'}});
  assert.ok(signed.every(svg => svg.includes('ĐÃ DUYỆT THEO HỒ SƠ ĐÍNH KÈM')));
});
await check('a section intersects a pitched rectangle at interpolated height', () => {
  const points = [{x:0,y:3,z:0},{x:4,y:3,z:0},{x:4,y:5,z:4},{x:0,y:5,z:4}];
  const segments = sectionSegments(points, 2);
  assert.equal(segments.length, 1);
  close(segments[0][0].z, 0); close(segments[0][0].y, 3);
  close(segments[0][1].z, 4); close(segments[0][1].y, 5);
});
await check('outside and vertex-tangent sections do not invent a segment', () => {
  assert.deepEqual(sectionSegments(box(0,0,4,4),5),[]);
  assert.deepEqual(sectionSegments([{x:0,y:3,z:0},{x:4,y:3,z:0},{x:4,y:3,z:4}],0),[]);
});
await check('a concave section keeps disjoint spans separated', () => {
  const points = [[0,0],[4,0],[4,1],[1,1],[1,3],[4,3],[4,4],[0,4]].map(([x,z])=>({x,y:3,z}));
  const spans = sectionSegments(points,2).map(pair=>pair.map(p=>p.z));
  assert.deepEqual(spans,[[0,1],[3,4]]);
});
await check('section along a reflex boundary keeps its entire boundary extent', () => {
  const points = [[0,0],[4,0],[4,2],[2,2],[2,4],[0,4]].map(([x,z])=>({x,y:3,z}));
  const spans = sectionSegments(points,2);
  const coverage = spans.reduce((sum,[a,b])=>sum+Math.abs(b.z-a.z),0);
  close(coverage,4);
});
await check('missing and non-finite roof geometry blocks an export', () => {
  assert.throws(()=>buildDrawingSheets({...fixture,roofs:[]}));
  assert.throws(()=>buildDrawingSheets({...fixture,roofs:[{points:[]}]}));
  assert.throws(()=>buildDrawingSheets({...fixture,roofs:[{points:[{x:0,y:3,z:0},{x:NaN,y:3,z:0},{x:0,y:3,z:1}]}]}));
});

let harness, fixtureDir;
if (!process.argv.includes('--pure')) {
  await check('actual Chrome A3 PDF is three vector pages with matching revision and scale', async () => {
    fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(),'solar3d-drawing-fixture-'));
    await fs.writeFile(path.join(fixtureDir,'index.html'),html,'utf8');
    harness = await createHarness({root:fixtureDir,output:testOptions().output,
      readyExpression:'document.readyState === "complete" && document.querySelectorAll(".drawing-sheet svg").length === 3'});
    const dom = await harness.evalJs(`JSON.stringify((()=>{
      const svgs=[...document.querySelectorAll('.drawing-sheet svg')];
      return {count:svgs.length,script:document.querySelectorAll('script,img,iframe,foreignObject').length,xss:window.__exportXSS||0,
        sizes:svgs.map(s=>[s.getAttribute('width'),s.getAttribute('height')]),
        xmlErrors:svgs.map(s=>new DOMParser().parseFromString(new XMLSerializer().serializeToString(s),'image/svg+xml').querySelectorAll('parsererror').length)};
    })())`);
    const parsed = JSON.parse(dom);
    assert.equal(parsed.count,3); assert.equal(parsed.script,0); assert.equal(parsed.xss,0);
    assert.ok(parsed.xmlErrors.every(count=>count===0));
    await harness.evalJs('document.fonts.ready.then(()=>true)');
    await harness.shot('a3-vector-preview.png');
    const pdf = await harness.send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false,marginTop:0,marginBottom:0,marginLeft:0,marginRight:0});
    const pdfPath = await harness.artifact('drawing-set-A3.pdf',Buffer.from(pdf.result.data,'base64'));
    await harness.artifact('drawing-set.html',html);
    for(let i=0;i<sheets.length;i++) await harness.artifact(`SOL-0${i+1}.svg`,sheets[i]);
    const python = String.raw`import fitz,json,sys
d=fitz.open(sys.argv[1]); pages=[]
for p in d:
    roofs=[]
    for item in p.get_drawings():
        fill=item.get('fill')
        if fill and max(abs(fill[i]-[237/255,241/255,244/255][i]) for i in range(3))<0.004:
            roofs.append([item['rect'].width,item['rect'].height])
    pages.append({'width':p.rect.width,'height':p.rect.height,'text':p.get_text(),'images':len(p.get_images()),'drawings':len(p.get_drawings()),'roofs':roofs})
print('__DRAWING_JSON__'+json.dumps({'pages':pages},ensure_ascii=True))`;
    const pythonResult = await execute('python',['-c',python,pdfPath],{maxBuffer:1024*1024,windowsHide:true});
    const marker = pythonResult.stdout.lastIndexOf('__DRAWING_JSON__');
    assert.ok(marker>=0,'PDF inspection did not return structured results');
    const extracted = JSON.parse(pythonResult.stdout.slice(marker+'__DRAWING_JSON__'.length).trim());
    extracted.parserWarnings = pythonResult.stdout.slice(0,marker).trim();
    assert.equal(extracted.pages.length,3);
    extracted.pages.forEach((page,i)=>{
      close(page.width,420*72/25.4,1); close(page.height,297*72/25.4,1);
      assert.equal(page.images,0); assert.ok(page.drawings>5);
      assert.ok(page.text.includes(`SOL-0${i+1}`));
      assert.ok(page.text.includes('REV<&7 / 7'));
      assert.ok(page.text.includes('2 tấm')); assert.ok(page.text.includes('1.24 kWp'));
    });
    assert.ok(extracted.pages[0].roofs.some(([width,height])=>Math.abs(width-300*72/25.4)<1&&Math.abs(height-100*72/25.4)<1));
    assert.equal(harness.runtimeErrors.length,0);
    await harness.artifact('drawing-pdf-inspection.json',JSON.stringify(extracted,null,2));
    return {pdf:pdfPath,pageCount:3,sizes:extracted.pages.map(p=>[p.width,p.height]),imageCounts:extracted.pages.map(p=>p.images)};
  });
}
try {
  if(harness) await harness.artifact('design-drawings-results.json',JSON.stringify(results,null,2));
} finally {
  await harness?.cleanup();
  if(fixtureDir && path.dirname(path.resolve(fixtureDir))===path.resolve(os.tmpdir()) && path.basename(fixtureDir).startsWith('solar3d-drawing-fixture-')) {
    await fs.rm(fixtureDir,{recursive:true,force:true,maxRetries:3,retryDelay:100});
  }
}
const failed = results.filter(result=>!result.pass);
console.log(`${results.length-failed.length}/${results.length} drawing checks passed`);
if(failed.length) process.exitCode=1;
