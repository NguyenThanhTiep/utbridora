import{executeMetadataCases}from'./fix01-metadata-cases.mjs';
export async function run(ctx){const tests=[
 {name:'I01-valid-seq9-index9',fixture:'count-200',seq:9,changes:{},accept:true},
 {name:'I02-plus1-in-range-0-1',fixture:'count-21',seq:0,changes:{'fragment.index':'1'},accept:false,equalityOnly:true,cause:'Legacy+1 still in0..K-1; equality alone must reject'},
 {name:'I03-plus1-in-range-1-2',fixture:'count-200',seq:1,changes:{'fragment.index':'2'},accept:false,equalityOnly:true,cause:'Legacy+1 still in0..K-1; equality alone must reject'},
 {name:'I04-minus1-in-range-1-0',fixture:'count-21',seq:1,changes:{'fragment.index':'0'},accept:false,equalityOnly:true,cause:'Other zero-based index in range but wrong equality'},
 {name:'I05-index-equals-K-9-10',fixture:'count-200',seq:9,changes:{'fragment.index':'10'},accept:false,equalityOnly:true,cause:'Covers both pair9,10 and index==K; counted once'},
 ...[['I06-index-missing',null],['I07-index-empty',''],['I08-index-negative','-1'],['I09-index-nonnumeric','wat']].map(([name,value])=>({name,changes:{'fragment.index':value},accept:false,cause:'Only index changed; valid background seq0/index0 contract'})),
 {name:'I10-seq-and-index-both-missing',changes:{'fragment.index':null,'df.chunk.seq':null},accept:false,cause:'Missing defaults must never make overall predicate valid'}];
 ctx.save('index-regression-coverage.json',{additionalCaseIds:tests.map(x=>x.name),reusedWithoutRecount:[{requirement:'valid0,0',case:'M01-valid-zero-based'},{requirement:'valid1,1',case:'M02-valid-final-seq1'},{requirement:'wrong fragment.count',case:'M18-fragment-count-wrong'},{requirement:'wrong record.count',case:'M17-count-wrong'}],indexEqualsKAlso:'I05-index-equals-K-9-10'});return executeMetadataCases(ctx,tests,'index-regression-results.json');}
