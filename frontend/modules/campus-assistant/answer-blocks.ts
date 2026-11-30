/** Plain text only: no HTML/Markdown execution or new links inside an answer. */
export type AnswerBlock = { kind: "paragraph" | "bullets" | "steps"; lines: {text:string; number?:number}[] };
export function answerBlocks(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  let block: AnswerBlock | undefined;
  const flush = () => { if (block) blocks.push(block); block = undefined; };
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue; }
    const bullet = /^\s*[-•*]\s+(.+)$/.exec(line);
    const step = /^\s*(\d{1,4})[.)]\s+(.+)$/.exec(line);
    const kind = bullet ? "bullets" : step ? "steps" : "paragraph";
    if (block?.kind !== kind) { flush(); block = {kind, lines:[]}; }
    block!.lines.push({text:bullet?.[1] ?? step?.[2] ?? line, ...(step ? {number:Number(step[1])} : {})});
  }
  flush();
  return blocks;
}
