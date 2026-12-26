type MonthImage = { label: string; done: number; goal: number; svg: SVGSVGElement };

const grapeWidth = 272;
const grapeHeight = 174;

// A standalone SVG keeps each bunch's gradient IDs local to its own image.
function loadBunch(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(grapeWidth));
  copy.setAttribute("height", String(grapeHeight));
  copy.setAttribute("preserveAspectRatio", "xMidYMid meet");
  const xml = new XMLSerializer().serializeToString(copy);
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("포도송이 그림을 읽지 못했어요."));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  });
}

export async function saveYearImage(
  year: number,
  habitName: string,
  months: MonthImage[],
): Promise<void> {
  if (months.length !== 12) throw new Error("열두 달의 기록이 필요해요.");
  const images = await Promise.all(months.map(({ svg }) => loadBunch(svg)));
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1580;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("이미지를 만들 수 없어요.");

  const accent = "#7951b4";
  const font = getComputedStyle(document.body).fontFamily;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, color: string, width: number) => {
    ctx.font = `700 ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
  };

  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, "#ffe9ee");
  sky.addColorStop(0.38, "#fff9ef");
  sky.addColorStop(1, "#f5eafe");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Little four-point sparkles frame the title and the signature.
  for (const [x, y, radius] of [[202, 89, 19], [165, 126, 10], [1000, 89, 19], [1037, 126, 10],
    [462, 1514, 11], [738, 1514, 11]]) {
    ctx.fillStyle = "#d4a25a";
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.quadraticCurveTo(x, y, x, y + radius);
    ctx.quadraticCurveTo(x, y, x - radius, y);
    ctx.quadraticCurveTo(x, y, x, y - radius);
    ctx.fill();
  }
  const total = months.reduce((sum, month) => sum + month.done, 0);
  text(`${year}년 나의 포도밭`, 600, 93, 62, "#472d50", 710);
  text(habitName, 600, 162, 33, "#73556f", 1040);
  text(`올해 ${total.toLocaleString("ko-KR")}번 실천했어요`, 600, 212, 29, accent, 1040);

  months.forEach(({ label, done, goal }, index) => {
    const x = 63 + (index % 3) * 366;
    const y = 263 + Math.floor(index / 3) * 302;
    ctx.beginPath();
    ctx.roundRect(x, y, 342, 280, 34);
    ctx.fillStyle = "#fffefd";
    ctx.fill();
    ctx.strokeStyle = "#eedfe8";
    ctx.lineWidth = 2;
    ctx.stroke();
    text(label, x + 171, y + 35, 26, "#553a58", 300);
    ctx.drawImage(images[index], x + 35, y + 52, grapeWidth, grapeHeight);
    text(goal ? `${done} / ${goal}회` : `${done}회`, x + 171, y + 248, 24,
      done ? accent : "#8c7b88", 300);
  });
  text("오늘도 한 알", 600, 1516, 32, accent, 222);

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("이미지를 저장할 수 없어요."));
    }, "image/png");
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(png);
  link.download = `오늘도-한-알-${year}년-포도밭.png`;
  document.body.append(link);
  link.click();
  link.remove();
  // Keep the URL alive while mobile browsers hand the file to the download manager.
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
}
