function pdf(s){
 const text=['LOCAL MOCK DEMO - NOT LEGAL EVIDENCE','UT.Bridora tax verification demo 2026-11-30','Scenario: '+s.key,'This file is synthetic test evidence.','No statement about the real organization or taxpayer status.'];
 const stream='BT /F1 18 Tf 55 750 Td '+text.map((t,i)=>(i?'0 -36 Td ':'')+'('+t+') Tj').join('\n')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let doc='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(doc));doc+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}const xref=Buffer.byteLength(doc);doc+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(doc);
}

module.exports={pdf};
