"""Canonical Git code identity; documentation-only follow-ups do not invalidate tested images."""
import hashlib,subprocess
from g7 import ROOT
def source_digest():
    rows=subprocess.check_output(['git','ls-tree','-r','HEAD'],cwd=ROOT,text=True,encoding='utf-8').splitlines()
    selected=[]
    for row in rows:
        meta,path=row.split('\t',1)
        if path.endswith('.md'):continue
        if path.startswith(('src/main/','dataflow/backend/src/main/','dataflow/dev/g7-duy/','web-demo/')):
            selected.append(row)
        elif path in ['pom.xml','mvnw','mvnw.cmd'] or path.startswith('.mvn/'):selected.append(row)
    return hashlib.sha256(('\n'.join(selected)+'\n').encode()).hexdigest()
