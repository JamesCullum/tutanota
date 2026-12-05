"""The Pulse logo (segmented P with a pulse line), with the skew already applied, in a 256 design space."""
import math

SKEW = math.tan(math.radians(-17))
SCALE = 0.86
OFFSET = (134, 128)

STEM = [(100, 52), (108, 52), (108, 204), (78, 204), (78, 74)]
BOWL = [(120, 52), (160, 52), (178, 70), (178, 125), (160, 143), (120, 143), (120, 113), (148, 113), (148, 82), (120, 82)]
PULSE = [(120, 178), (142, 178), (151, 156), (163, 202), (172, 166), (179, 178), (198, 178)]
PULSE_WIDTH = 11
GRADIENT = [(70, 50), (190, 210)]
COLORS = {"rose": "#E8457F", "ember": "#B4245C", "violet": "#7B5CE0", "glow": "#FFF4F7", "night": "#1A0A12"}


def design(point):
	x, y = point[0] - 128, point[1] - 128
	x = x + SKEW * y
	return (x * SCALE + OFFSET[0], y * SCALE + OFFSET[1])


def shapes():
	return {
		"stem": [design(p) for p in STEM],
		"bowl": [design(p) for p in BOWL],
		"pulse": [design(p) for p in PULSE],
		"gradient": [design(p) for p in GRADIENT],
		"pulse_width": PULSE_WIDTH * SCALE,
	}


def bounds():
	s = shapes()
	pts = s["stem"] + s["bowl"] + s["pulse"]
	half = s["pulse_width"] / 2
	return (min(p[0] for p in pts) - half, min(p[1] for p in pts) - half, max(p[0] for p in pts) + half, max(p[1] for p in pts) + half)


def fitted(size, content):
	"""Maps the logo into a size x size viewport, the content taking `content` of the size, centered."""
	x0, y0, x1, y1 = bounds()
	scale = content * size / max(x1 - x0, y1 - y0)
	cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
	f = lambda p: (round((p[0] - cx) * scale + size / 2, 2), round((p[1] - cy) * scale + size / 2, 2))
	s = shapes()
	return {k: ([f(p) for p in v] if isinstance(v, list) else round(v * scale, 2)) for k, v in s.items()}


def path(points, closed=True):
	d = "M" + " L".join(f"{x} {y}" for x, y in points)
	return d + (" Z" if closed else "")


if __name__ == "__main__":
	print(bounds())
