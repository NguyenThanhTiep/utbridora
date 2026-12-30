import assert from 'node:assert/strict';

export async function run(ctx) {
  assert(ctx.pg02Mode);
  const script = "import ast,pathlib,json; p=pathlib.Path('/dataflow/harness/pg02-fixture-server.py'); ast.parse(p.read_text(encoding='utf-8'),filename=str(p)); print(json.dumps({'file':p.name,'status':'PASS_AST_PARSE_ONLY','execution':False}))";
  const result = JSON.parse(await ctx.d('parse new owned PG02 synthetic server without executing or writing pycache', ['exec', ctx.id, 'python3', '-c', script]));
  ctx.save('pg02-python-syntax.json', result);
  return result;
}
