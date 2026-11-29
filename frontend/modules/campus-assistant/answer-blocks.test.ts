import {expect,it} from "vitest";
import {answerBlocks} from "./answer-blocks";
it("separates paragraphs and lists without losing line breaks",()=>{
 expect(answerBlocks("First line\nsecond line\n\n- One\n• Two\n\nLast paragraph")).toEqual([
  {kind:"paragraph",lines:[{text:"First line"},{text:"second line"}]},
  {kind:"bullets",lines:[{text:"One"},{text:"Two"}]},
  {kind:"paragraph",lines:[{text:"Last paragraph"}]},
 ]);
});
it("preserves explicit step numbers rather than silently renumbering",()=>{
 expect(answerBlocks("3. Contact the Registrar\n7) Check the result")[0]).toEqual({kind:"steps",lines:[{text:"Contact the Registrar",number:3},{text:"Check the result",number:7}]});
});
it("keeps untrusted HTML, markdown links, URLs and Arabic as plain text",()=>{
 const text="<img src=x onerror=alert(1)> [click](javascript:alert(1))\nمرحباً بك https://example.com";
 expect(answerBlocks(text)[0].lines.map(line=>line.text).join("\n")).toBe(text);
});
it("omits empty blocks and leaves hyphenated prose intact",()=>{
 expect(answerBlocks("\n\n\n")).toEqual([]);
 expect(answerBlocks("Full-time students\r\n\r\nAUB guidance").map(block=>block.kind)).toEqual(["paragraph","paragraph"]);
});
