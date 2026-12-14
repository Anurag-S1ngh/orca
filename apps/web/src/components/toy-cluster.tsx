import type { CSSProperties, ReactNode } from "react";

/*
 * Decorative toy-box illustration for the hero: big blob characters with dot
 * eyes, smiles, waving arms and little shoes, packed with research props
 * (magnifier, receipt, check badge, chart, coins, sparkles). Purely decorative,
 * so every SVG is aria-hidden. Motion lives in globals.css (.toy-bob, .toy-sway,
 * .toy-blink, .toy-spin, .toy-leg) and is switched off for reduced motion.
 */

const INK = "#343433";
const BLUE = "#00B3FF";
const BLUE_SOFT = "#7FCFFF";
const BLUE_LIGHT = "#5CC8FF";
const RED = "#FF3F00";
const RED_LIGHT = "#FF6A2E";
const YELLOW = "#FFCE6D";
const GOLD_EDGE = "#F0AE3C";
const GREEN = "#0AA96A";
const GREEN_LIGHT = "#3CC88A";
const BEIGE = "#E9E2D4";
const BEIGE_DARK = "#D8CDB8";
const SHOE_RED = "#FF5A1F";
const SHOE_YELLOW = "#FFC24D";

type Motion = "bob" | "sway" | "spin" | "twinkle" | "still";

const motionVars = (duration: number, delay: number): CSSProperties =>
	({
		"--toy-dur": `${duration}s`,
		"--toy-delay": `${delay}s`,
		"--toy-blink": `${3.8 + (delay % 1.7)}s`,
	}) as CSSProperties;

const MOTION_CLASS: Record<Motion, string> = {
	bob: "toy-bob",
	sway: "toy-sway",
	spin: "toy-spin",
	twinkle: "toy-twinkle",
	still: "",
};

/** Default parallax depth per motion: characters float mid-depth, sparkles further. */
const DEPTH: Record<Motion, number> = {
	bob: 14,
	sway: 22,
	spin: 18,
	twinkle: 30,
	still: 6,
};

/**
 * Positions a piece, pops it in, then runs its idle loop. `depth` is how far it
 * drifts with the pointer (--mx/--my set by the hero); `poke` lets it boing when clicked or tapped.
 */
const Piece = ({
	x,
	y,
	scale = 1,
	rotate = 0,
	motion = "bob",
	duration = 3.4,
	delay = 0,
	depth,
	poke = false,
	children,
}: {
	x: number;
	y: number;
	scale?: number;
	rotate?: number;
	motion?: Motion;
	duration?: number;
	delay?: number;
	depth?: number;
	poke?: boolean;
	children: ReactNode;
}) => {
	const drift = depth ?? DEPTH[motion];
	return (
		<g
			style={{
				transform: `translate(calc(var(--mx, 0) * ${drift}px), calc(var(--my, 0) * ${drift}px))`,
			}}
		>
			<g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
				<g
					className="pop-in"
					style={
						{
							transformBox: "fill-box",
							transformOrigin: "center",
							"--pop-index": Math.round(delay * 3),
						} as CSSProperties
					}
				>
					<g className={poke ? "toy-poke" : undefined}>
						<g
							className={MOTION_CLASS[motion]}
							style={motionVars(duration, delay)}
						>
							{children}
						</g>
					</g>
				</g>
			</g>
		</g>
	);
};

/** Eyes glance toward the pointer. */
const LOOK: CSSProperties = {
	transform:
		"translate(calc(var(--mx, 0) * 3.5px), calc(var(--my, 0) * 2.5px))",
};

/* ---------- Faces, arms, legs ---------- */

const Face = ({
	y = 0,
	delay = 0,
	happy = false,
	size = 1,
}: {
	y?: number;
	delay?: number;
	/** Closed, smiling eyes (^ ^) instead of dots. */
	happy?: boolean;
	size?: number;
}) => (
	<g transform={`translate(0 ${y}) scale(${size})`}>
		<g style={LOOK}>
			{happy ? (
				<g fill="none" stroke={INK} strokeLinecap="round" strokeWidth={3.6}>
					<path d="M-17 -3 Q-11 -10 -5 -3" />
					<path d="M5 -3 Q11 -10 17 -3" />
				</g>
			) : (
				<g className="toy-blink" style={motionVars(0, delay)}>
					<ellipse cx={-11} cy={-4} fill={INK} rx={4.4} ry={5.6} />
					<ellipse cx={11} cy={-4} fill={INK} rx={4.4} ry={5.6} />
				</g>
			)}
		</g>
		<path
			d="M-8 7 Q0 14 8 7"
			fill="none"
			stroke={INK}
			strokeLinecap="round"
			strokeWidth={3.4}
		/>
		<circle cx={-20} cy={6} fill="#FF8A80" opacity={0.45} r={4.5} />
		<circle cx={20} cy={6} fill="#FF8A80" opacity={0.45} r={4.5} />
	</g>
);

/** Two stick arms with round hands; the right one waves. */
const Arms = ({
	y,
	reach,
	delay = 0,
	hand = INK,
}: {
	y: number;
	reach: number;
	delay?: number;
	hand?: string;
}) => (
	<g
		className="text-foreground"
		fill="none"
		stroke="currentColor"
		strokeLinecap="round"
		strokeWidth={6}
	>
		<path
			d={`M${-reach + 14} ${y} Q${-reach - 6} ${y + 6} ${-reach - 22} ${y + 22}`}
		/>
		<circle cx={-reach - 24} cy={y + 24} fill={hand} r={5.5} stroke="none" />
		<g
			className="toy-sway"
			style={{ ...motionVars(2.4, delay), transformOrigin: "0% 100%" }}
		>
			<path
				d={`M${reach - 14} ${y} Q${reach + 8} ${y - 4} ${reach + 22} ${y - 22}`}
			/>
			<circle cx={reach + 24} cy={y - 24} fill={hand} r={5.5} stroke="none" />
		</g>
	</g>
);

const Legs = ({
	y,
	spread = 16,
	length = 34,
	delay = 0,
	shoe = SHOE_YELLOW,
}: {
	y: number;
	spread?: number;
	length?: number;
	delay?: number;
	shoe?: string;
}) => (
	<g>
		{[-1, 1].map((side) => (
			<g
				className="toy-leg"
				key={side}
				style={motionVars(0, delay + (side > 0 ? 0.45 : 0))}
			>
				<path
					className="text-foreground"
					d={`M${side * spread} ${y} L${side * (spread + 3)} ${y + length}`}
					fill="none"
					stroke="currentColor"
					strokeLinecap="round"
					strokeWidth={6}
				/>
				<rect
					fill={shoe}
					height={11}
					rx={5.5}
					width={20}
					x={side * (spread + 3) - (side > 0 ? 4 : 16)}
					y={y + length - 5}
				/>
			</g>
		))}
	</g>
);

const ring = (count: number, radius: number, start = -90) =>
	Array.from({ length: count }, (_, i) => {
		const angle = ((start + (360 / count) * i) * Math.PI) / 180;
		return {
			key: i,
			x: Math.cos(angle) * radius,
			y: Math.sin(angle) * radius,
		};
	});

/* ---------- Characters ---------- */

const BlueFlower = ({ delay = 0 }: { delay?: number }) => (
	<g>
		<Legs delay={delay} shoe={SHOE_YELLOW} spread={22} y={70} />
		<Arms delay={delay} reach={74} y={18} />
		{ring(8, 52).map((p) => (
			<circle cx={p.x} cy={p.y} fill={BLUE_SOFT} key={p.key} r={34} />
		))}
		<circle fill={BLUE_SOFT} r={56} />
		<rect
			fill={BLUE}
			height={78}
			rx={14}
			transform="rotate(-4)"
			width={78}
			x={-39}
			y={-40}
		/>
		<Face delay={delay} size={1.25} />
	</g>
);

const RedFlower = ({ delay = 0 }: { delay?: number }) => (
	<g>
		<Legs delay={delay} shoe={SHOE_YELLOW} spread={16} y={60} />
		<Arms delay={delay} reach={62} y={14} />
		{ring(6, 44).map((p) => (
			<circle cx={p.x} cy={p.y} fill={RED} key={p.key} r={32} />
		))}
		<circle fill={RED_LIGHT} r={36} />
		<Face delay={delay} happy />
	</g>
);

const GreenBean = ({ delay = 0 }: { delay?: number }) => (
	<g>
		<Legs delay={delay} shoe={SHOE_RED} spread={18} y={46} />
		<Arms delay={delay} reach={70} y={6} />
		<ellipse
			cx={0}
			cy={0}
			fill={GREEN_LIGHT}
			rx={78}
			ry={56}
			transform="rotate(-8)"
		/>
		<path
			d="M-24 -52 q8 -18 20 -4 q10 -16 20 2 q12 -10 14 8"
			fill={YELLOW}
			stroke={YELLOW}
			strokeLinejoin="round"
			strokeWidth={6}
		/>
		<Face delay={delay} happy y={-4} />
	</g>
);

const YellowTriangle = ({ delay = 0 }: { delay?: number }) => (
	<g>
		<Legs delay={delay} shoe={GREEN} spread={22} y={50} />
		<Arms delay={delay} reach={58} y={18} />
		<path
			d="M0 -70 L66 44 L-66 44 Z"
			fill={YELLOW}
			stroke={YELLOW}
			strokeLinejoin="round"
			strokeWidth={28}
		/>
		<path d="M44 -26 q22 -6 22 16 q-14 6 -22 -16" fill={RED} />
		<Face delay={delay} y={14} />
	</g>
);

/* ---------- Props ---------- */

/** A coin seen at an angle, with a shine stripe. */
const Coin = () => (
	<g transform="rotate(-18)">
		<ellipse cx={3} cy={5} fill={GOLD_EDGE} rx={30} ry={22} />
		<ellipse fill={YELLOW} rx={30} ry={22} />
		<path d="M-10 -21 L6 21 L18 18 L2 -22 Z" fill="#FFE3A3" opacity={0.85} />
	</g>
);

/** Four-point sparkle. */
const Sparkle = ({ color = YELLOW }: { color?: string }) => (
	<path
		d="M0 -16 C2 -5 5 -2 16 0 C5 2 2 5 0 16 C-2 5 -5 2 -16 0 C-5 -2 -2 -5 0 -16 Z"
		fill={color}
	/>
);

const Heart = ({ color = RED }: { color?: string }) => (
	<path
		d="M0 22 C-32 2 -30 -22 -14 -25 C-5 -26 0 -19 0 -15 C0 -19 5 -26 14 -25 C30 -22 32 2 0 22 Z"
		fill={color}
	/>
);

const Magnifier = () => (
	<g>
		<circle fill="none" r={24} stroke={BLUE_LIGHT} strokeWidth={11} />
		<path
			d="M17 17 L38 38"
			stroke={BLUE_LIGHT}
			strokeLinecap="round"
			strokeWidth={13}
		/>
		<path
			d="M-10 -12 a14 14 0 0 1 12 -4"
			fill="none"
			opacity={0.7}
			stroke="#FFFFFF"
			strokeLinecap="round"
			strokeWidth={4}
		/>
	</g>
);

/** A receipt with a zigzag bottom: "research with receipts". */
const Receipt = () => (
	<g>
		<path
			d="M-34 -44 H34 V40 L26 34 L18 40 L10 34 L2 40 L-6 34 L-14 40 L-22 34 L-34 40 Z"
			fill={BEIGE}
		/>
		{[-26, -12, 2, 16].map((y, i) => (
			<rect
				fill={BEIGE_DARK}
				height={6}
				key={y}
				rx={3}
				width={i === 3 ? 30 : 48}
				x={-24}
				y={y}
			/>
		))}
	</g>
);

const CheckBadge = () => (
	<g>
		<circle fill={BEIGE} r={34} />
		<path
			d="M-14 1 L-4 11 L15 -10"
			fill="none"
			stroke={GREEN}
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={9}
		/>
	</g>
);

/** A soft tile with a little bar chart. */
const ChartTile = () => (
	<g>
		<rect fill={BEIGE} height={78} rx={20} width={78} x={-39} y={-39} />
		<rect fill={BEIGE_DARK} height={22} rx={5} width={11} x={-21} y={4} />
		<rect fill={BLUE_LIGHT} height={36} rx={5} width={11} x={-5} y={-10} />
		<rect fill={BEIGE_DARK} height={28} rx={5} width={11} x={11} y={-2} />
	</g>
);

const Bubble = ({ color = GREEN }: { color?: string }) => (
	<g>
		<rect fill={color} height={46} rx={20} width={72} x={-36} y={-24} />
		<path d="M-16 20 L-26 36 L-2 21 Z" fill={color} />
		{[-15, 0, 15].map((cx) => (
			<circle cx={cx} fill="#FFFFFF" key={cx} r={4.2} />
		))}
	</g>
);

const Padlock = ({ color = YELLOW }: { color?: string }) => (
	<g>
		<path
			d="M-15 -2 V-16 A15 15 0 0 1 15 -16 V-2"
			fill="none"
			stroke={GOLD_EDGE}
			strokeLinecap="round"
			strokeWidth={8}
		/>
		<rect fill={color} height={38} rx={11} width={48} x={-24} y={-4} />
		<path d="M-12 4 L4 30" opacity={0.6} stroke="#FFFFFF" strokeWidth={6} />
	</g>
);

const Gear = ({ color = BEIGE_DARK }: { color?: string }) => (
	<g>
		{ring(8, 20).map((p, i) => (
			<rect
				fill={color}
				height={13}
				key={p.key}
				rx={3}
				transform={`rotate(${i * 45}) translate(-6.5 -29)`}
				width={13}
			/>
		))}
		<circle fill={color} r={22} />
		<circle className="fill-background" r={8} />
	</g>
);

/** Chunky arrow pointing toward the headline. */
const Arrow = ({ color = GREEN }: { color?: string }) => (
	<path
		d="M-30 0 L-4 -24 L-4 -10 L30 -10 L30 10 L-4 10 L-4 24 Z"
		fill={color}
		stroke={color}
		strokeLinejoin="round"
		strokeWidth={6}
	/>
);

const PaperPlane = ({ color = BLUE_LIGHT }: { color?: string }) => (
	<path
		d="M-24 4 L26 -22 L8 26 L2 8 Z"
		fill={color}
		stroke={color}
		strokeLinejoin="round"
		strokeWidth={5}
	/>
);

const Dot = ({
	x,
	y,
	r,
	color,
}: {
	x: number;
	y: number;
	r: number;
	color: string;
}) => <circle cx={x} cy={y} fill={color} r={r} />;

const Blob = ({ x, y, r }: { x: number; y: number; r: number }) => (
	<circle className="fill-toy-beige" cx={x} cy={y} r={r} />
);

/* ---------- Compositions (viewBox 560 × 720; the headline is beyond the inner edge) ---------- */

const LeftScene = () => (
	<>
		<Blob r={150} x={400} y={330} />
		<Blob r={100} x={250} y={590} />
		<Blob r={52} x={480} y={630} />
		<Dot color={GREEN} r={26} x={180} y={120} />
		<Dot color={RED} r={24} x={120} y={590} />
		<Dot color={BLUE_LIGHT} r={12} x={360} y={560} />
		<Dot color={BEIGE_DARK} r={11} x={540} y={480} />
		<Piece
			delay={0.5}
			duration={4.6}
			motion="sway"
			rotate={-10}
			scale={1.2}
			x={140}
			y={360}
		>
			<Receipt />
		</Piece>
		<Piece delay={1.1} duration={5.5} motion="spin" scale={1.4} x={330} y={110}>
			<Coin />
		</Piece>
		<Piece delay={0.7} duration={3.6} motion="sway" x={505} y={140}>
			<Magnifier />
		</Piece>
		<Piece delay={0} duration={3.8} poke scale={1.45} x={390} y={330}>
			<BlueFlower />
		</Piece>
		<Piece delay={0.9} duration={4.2} motion="sway" scale={1.3} x={510} y={530}>
			<Heart />
		</Piece>
		<Piece
			delay={1.5}
			duration={6.4}
			motion="spin"
			scale={1.15}
			x={330}
			y={600}
		>
			<Coin />
		</Piece>
		<Piece delay={1.2} duration={7} motion="sway" scale={1.1} x={430} y={640}>
			<Gear />
		</Piece>
		<Piece delay={1.8} duration={4.6} motion="sway" scale={1.1} x={240} y={210}>
			<PaperPlane />
		</Piece>
		{[
			{ x: 250, y: 120, s: 0.8, d: 0.3 },
			{ x: 545, y: 300, s: 1, d: 0.8 },
			{ x: 445, y: 80, s: 0.7, d: 1.4 },
			{ x: 220, y: 480, s: 0.8, d: 1.9 },
			{ x: 545, y: 660, s: 0.8, d: 2.2 },
		].map((s) => (
			<Piece
				delay={s.d}
				duration={3 + s.d}
				key={`${s.x}-${s.y}`}
				motion="twinkle"
				scale={s.s}
				x={s.x}
				y={s.y}
			>
				<Sparkle />
			</Piece>
		))}
	</>
);

const RightScene = () => (
	<>
		<Blob r={120} x={160} y={240} />
		<Blob r={120} x={170} y={555} />
		<Blob r={100} x={350} y={400} />
		<Dot color={BLUE_LIGHT} r={16} x={40} y={650} />
		<Dot color={GREEN} r={13} x={300} y={655} />
		<Dot color={YELLOW} r={13} x={300} y={240} />
		<Dot color={BEIGE_DARK} r={11} x={30} y={110} />
		<Piece delay={0.3} duration={5.2} x={300} y={100}>
			<ChartTile />
		</Piece>
		<Piece delay={1} duration={4.4} x={440} y={150}>
			<CheckBadge />
		</Piece>
		<Piece delay={0.2} duration={4} motion="sway" x={530} y={260}>
			<Bubble />
		</Piece>
		<Piece
			delay={0.1}
			duration={3.3}
			poke
			rotate={-6}
			scale={1.05}
			x={160}
			y={225}
		>
			<GreenBean delay={0.1} />
		</Piece>
		<Piece delay={0.5} duration={3.7} poke scale={1.05} x={345} y={395}>
			<RedFlower delay={0.5} />
		</Piece>
		<Piece delay={1.6} duration={4.6} motion="sway" x={45} y={420}>
			<Arrow />
		</Piece>
		<Piece delay={1.3} duration={4.2} motion="sway" x={510} y={430}>
			<Padlock />
		</Piece>
		<Piece delay={0.8} duration={3.9} poke scale={1.2} x={170} y={555}>
			<YellowTriangle delay={0.8} />
		</Piece>
		<Piece delay={1.9} duration={6} motion="spin" scale={1.1} x={360} y={610}>
			<Coin />
		</Piece>
		<Piece delay={1.4} duration={4.4} motion="sway" x={480} y={615}>
			<Magnifier />
		</Piece>
		<Piece delay={0.6} duration={4.8} motion="sway" rotate={-20} x={60} y={70}>
			<PaperPlane color={RED} />
		</Piece>
		{[
			{ x: 200, y: 60, s: 0.9, d: 0.4 },
			{ x: 250, y: 330, s: 0.7, d: 1.1 },
			{ x: 30, y: 300, s: 0.8, d: 1.7 },
			{ x: 280, y: 520, s: 0.7, d: 2.1 },
			{ x: 540, y: 520, s: 0.9, d: 0.9 },
		].map((s) => (
			<Piece
				delay={s.d}
				duration={3 + s.d}
				key={`${s.x}-${s.y}`}
				motion="twinkle"
				scale={s.s}
				x={s.x}
				y={s.y}
			>
				<Sparkle />
			</Piece>
		))}
	</>
);

export const ToyCluster = ({
	side,
	className,
}: {
	side: "left" | "right";
	className?: string;
}) => (
	<svg
		aria-hidden="true"
		className={`pointer-events-none select-none ${className ?? ""}`}
		focusable="false"
		preserveAspectRatio={side === "left" ? "xMaxYMid slice" : "xMinYMid slice"}
		viewBox="0 0 560 720"
	>
		{side === "left" ? <LeftScene /> : <RightScene />}
	</svg>
);

/** Compact row of the same characters for small screens and the form/login pages. */
export const ToyStrip = ({ className }: { className?: string }) => (
	<svg
		aria-hidden="true"
		className={`pointer-events-none select-none ${className ?? ""}`}
		focusable="false"
		viewBox="0 0 420 160"
	>
		<Blob r={58} x={92} y={78} />
		<Blob r={52} x={322} y={84} />
		<Piece delay={0.6} duration={5.2} motion="spin" scale={0.7} x={22} y={38}>
			<Coin />
		</Piece>
		<Piece delay={0} duration={3.6} poke scale={0.46} x={88} y={70}>
			<BlueFlower />
		</Piece>
		<Piece delay={0.3} duration={3.1} poke scale={0.46} x={196} y={84}>
			<GreenBean delay={0.3} />
		</Piece>
		<Piece
			delay={1.1}
			duration={2.8}
			motion="twinkle"
			scale={0.9}
			x={204}
			y={22}
		>
			<Sparkle />
		</Piece>
		<Piece delay={0.5} duration={3.4} poke scale={0.5} x={292} y={72}>
			<RedFlower delay={0.5} />
		</Piece>
		<Piece delay={0.8} duration={3.9} poke scale={0.46} x={372} y={82}>
			<YellowTriangle delay={0.8} />
		</Piece>
		<Piece delay={1.4} duration={4.8} motion="sway" scale={0.6} x={404} y={28}>
			<Heart />
		</Piece>
	</svg>
);
