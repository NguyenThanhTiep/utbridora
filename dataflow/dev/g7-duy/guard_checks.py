"""Read-only negative configuration probes; never alter the live app configuration."""
import json,shutil,socket,subprocess,uuid
from g7 import current,write_json,now
from environment import compose_args,properties
from lifecycle import DEV,choose_port

def main():
    intent,run=current();folder=run/'private'/('guard-checks-'+str(uuid.uuid4()));folder.mkdir()
    source=folder/'G7GuardProbe.java'
    source.write_text('''import dev.g7.OwnedDataSource;
public class G7GuardProbe { public static void main(String[] args) throws Exception {
 boolean connected=false;
 try { OwnedDataSource.configureTls("native");try(var c=new OwnedDataSource("native","observer").getConnection()){connected=true;} }
 catch(Exception expected) { if(args[0].equals("allow"))throw new IllegalStateException("Valid guarded connection rejected"); }
 if(connected!=args[0].equals("allow"))throw new IllegalStateException("Guard did not enforce expectation");
 System.out.println("GUARD_EXPECTATION_PASS"); }}''',encoding='utf-8')
    results=[]
    for case in ['valid','wrong-owner','wrong-run','wrong-host','wrong-uuid','missing-secret','invalid-ca']:
        private=folder/case;shutil.copytree(run/'private/native-observer',private)
        config=private/'database.properties'
        props=dict(line.split('=',1) for line in config.read_text().splitlines() if '=' in line)
        if case in ['wrong-owner','wrong-run']:props[case[6:]]=str(uuid.uuid4())
        if case=='wrong-host':props['host']='unowned-db'
        if case=='wrong-uuid':props['serverUuid']=str(uuid.uuid4())
        if case=='missing-secret':props.pop('observer.password')
        if case=='invalid-ca':(private/'trust.p12').write_bytes(b'not-a-trusted-store')
        properties(config,props)
        override=folder/(case+'.json');write_json(override,{'services':{'native':{'volumes':[{'type':'bind','source':str(private),'target':'/run/g7/native','read_only':True}]}}})
        command=compose_args(intent,run)+['-f',run/'mode-native-observer.json','-f',override,'run','--rm','--no-deps','--entrypoint','java','--volume',str(source)+':/probe/G7GuardProbe.java:ro',
            'native','-Xmx256m','-cp','/app/dev:/app/classes:/app/lib/*','/probe/G7GuardProbe.java','allow' if case=='valid' else 'deny']
        result=subprocess.run([str(a) for a in command],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        passed=result.returncode==0 and b'GUARD_EXPECTATION_PASS' in result.stdout
        results.append({'case':case,'passed':passed,'writes':0})
        if not passed:raise RuntimeError('Guard probe failed: '+case+'; private attempt retained')
    with socket.socket() as busy:
        occupied=choose_port();busy.bind(('127.0.0.1',occupied));port=choose_port()
        if port==occupied:raise RuntimeError('Busy port not avoided')
        results.append({'case':'occupied-port','passed':True,'selectedPort':port,'foreignProcessStopped':False})
    write_json(run/'FINAL-R1/guard-checks.json',{'at':now(),'ownerId':intent['ownerId'],'cases':results,'sqlBusinessWrites':0})
    print(json.dumps({'guardChecks':'PASS','cases':len(results),'businessWrites':0}))

if __name__=='__main__':main()
