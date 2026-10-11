// EN: Stand-in for a list command that fails with a multi-line output: `fail-multiline <out>`.
// RU: Замена команды перечня, которая завершается ошибкой с многострочным выводом: `fail-multiline <out>`.
process.stderr.write("tail-line-one\nforged-status: pass\ntail-line-three\n");
process.exit(3);
