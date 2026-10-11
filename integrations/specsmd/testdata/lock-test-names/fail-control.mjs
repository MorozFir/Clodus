// EN: Stand-in for a list command that fails with terminal control characters in its output: `fail-control <out>`.
// RU: Замена команды перечня, которая завершается ошибкой с управляющими символами терминала в выводе: `fail-control <out>`.
process.stderr.write(
  "\u001b[1A\u001b[2Kword-one\vword-two\fword-three\u0085word-four word-five word-six\u007fword-seven\n",
);
process.exit(3);
