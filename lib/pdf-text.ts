const FONT = '"Darbareh", Tahoma, sans-serif';

export function wrappedLines(ctx: CanvasRenderingContext2D, value: string, width: number, size: number, weight: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines: string[] = [];
  for (const word of value.replace(/\s+/g, " ").trim().split(" ")) {
    const candidate = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(candidate).width <= width) {
      if (lines.length) lines[lines.length - 1] = candidate;
      else lines.push(candidate);
      continue;
    }
    if (ctx.measureText(word).width <= width) {
      lines.push(word);
      continue;
    }
    let part = "";
    for (const character of word) {
      if (part && ctx.measureText(part + character).width > width) {
        lines.push(part);
        part = "";
      }
      part += character;
    }
    if (part) lines.push(part);
  }
  return lines.length ? lines : [""];
}

export function drawText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.direction = "rtl";
  ctx.fillText(value, x, y);
}
