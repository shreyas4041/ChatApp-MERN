// Points are 0..1 of the board; the pen width is relative to a 1000px board.
export const drawStroke = (context, { points, color, width }, { width: boardWidth, height }) => {
  const size = (width * boardWidth) / 1000;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = size;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  if (points.length === 1) {
    // A single tap is a dot.
    context.arc(points[0][0] * boardWidth, points[0][1] * height, size / 2, 0, Math.PI * 2);
    context.fill();
    return;
  }
  context.moveTo(points[0][0] * boardWidth, points[0][1] * height);
  points.slice(1).forEach(([x, y]) => context.lineTo(x * boardWidth, y * height));
  context.stroke();
};
