import {
	ArrowRight,
	Check,
	Cloud,
	Container,
	Database,
	GitBranch,
	GitFork,
	Layers,
	PlayCircle,
	Quote,
	ShieldCheck,
	Sparkles,
	Terminal,
	Zap,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/**
 * Temporary reference imagery (hotlinked from the public CDN) — replace with
 * CloudMan-owned art before launch. Company logos/testimonials are deliberately
 * NOT reproduced; those slots use neutral placeholders.
 */
const IMG = {
	hero: "https://dqy38fnwh4fqs.cloudfront.net/autosend/website/pixel-mountain-lake.png",
	feature1Light:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/email-api-landing-page-light.webp",
	feature1Dark:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/email-api-landing-page-dark.webp",
	feature2Light:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/campaign-landing-page-light.webp",
	feature2Dark:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/campaign-landing-page-dark.webp",
	feature3Light:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/email-automation-landing-page-light.webp",
	feature3Dark:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/email-automation-landing-page-dark.webp",
	multiLight:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/multi-project-support-mobile-light.png",
	multiDark:
		"https://dqy38fnwh4fqs.cloudfront.net/autosend/website/multi-project-support-mobile-dark.png",
} as const;

const PRIMARY_CTA =
	"inline-flex items-center justify-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 font-medium text-sm text-white shadow-sm transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-950";
const SECONDARY_CTA =
	"inline-flex items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-2.5 font-medium text-sm text-stone-800 transition-colors hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-white/15 dark:bg-white/[0.04] dark:text-stone-100 dark:hover:bg-white/[0.08]";

const FEATURES = [
	{
		id: "canvas",
		number: "#01",
		eyebrow: "Visual canvas",
		accent: "text-rose-500 dark:text-rose-400",
		title: (
			<>
				Design <em className="font-normal italic">every</em> AWS resource on one
				canvas.
			</>
		),
		body: "Drag EC2, ECS, Lambda, RDS, VPC, S3 and the rest onto a canvas, then wire dependencies with edges. CloudMan resolves the order and writes the OpenTofu.",
		points: [
			[
				"25 resource types",
				"Compute, data, networking, messaging, DNS and IAM.",
			],
			[
				"Typed configuration",
				"Every node has a side panel built from its schema.",
			],
			["Start anywhere", "Blank canvas, a curated template, or a prompt."],
			["Immutable versions", "Every save is a restorable snapshot."],
		],
		light: IMG.feature1Light,
		dark: IMG.feature1Dark,
		cta: { href: "/console" as Route, label: "Open console" },
	},
	{
		id: "review",
		number: "#02",
		eyebrow: "Review before deploy",
		accent: "text-indigo-600 dark:text-indigo-400",
		title: (
			<>
				See the plan, cost and <em className="font-normal italic">risk</em>{" "}
				before anything runs.
			</>
		),
		body: "Validate compiles the graph server-side and shows the generated files, an estimated monthly bill and a security review. Nothing touches your account until you approve.",
		points: [
			["Generated OpenTofu", "Browse every .tf file CloudMan will apply."],
			["Cost estimate", "Monthly spend per resource, before you deploy."],
			[
				"Risk review",
				"World-open groups, public databases, unencrypted volumes.",
			],
			["CloudFormation export", "A second, equivalent IaC representation."],
		],
		light: IMG.feature2Light,
		dark: IMG.feature2Dark,
		cta: { href: "/console" as Route, label: "Open console" },
	},
	{
		id: "deploy",
		number: "#03",
		eyebrow: "Approval-gated deploy",
		accent: "text-lime-600 dark:text-lime-400",
		title: (
			<>
				Approve every apply. Watch it{" "}
				<em className="font-normal italic">live</em>.
			</>
		),
		body: "A worker assumes your IAM role, plans, then waits. Approve from the browser and watch OpenTofu stream progress over SSE until the stack is live in your own account.",
		points: [
			["STS assume-role", "CloudMan never holds your AWS keys."],
			[
				"Human approval gate",
				"Plan → review → apply, with no mid-apply surprises.",
			],
			["Live event stream", "Every tofu line, in the deploy drawer."],
			["Remote state", "Per-project S3 state so teardown survives restarts."],
		],
		light: IMG.feature3Light,
		dark: IMG.feature3Dark,
		cta: { href: "/console" as Route, label: "Open console" },
	},
] as const;

const STATS = [
	["25", "AWS resource types"],
	["100%", "plan-gated deploys"],
	["<1s", "event stream latency"],
	["0", "silent changes"],
] as const;

const INTEGRATIONS = [
	{ name: "OpenTofu", icon: Terminal },
	{ name: "AWS", icon: Cloud },
	{ name: "GitHub", icon: GitFork },
	{ name: "Docker", icon: Container },
	{ name: "MongoDB", icon: Database },
	{ name: "Redis", icon: Zap },
	{ name: "Templates", icon: Layers },
	{ name: "Repo deploy", icon: GitBranch },
] as const;

const TESTIMONIALS = [
	{
		quote:
			"Having the plan, the cost and the risk in one review screen means we stopped shipping infra changes blind.",
		name: "Design partner",
		role: "Platform team",
	},
	{
		quote:
			"The approval gate is the part that sold us. Nothing reaches our account until someone signs off on the plan.",
		name: "Design partner",
		role: "Infrastructure lead",
	},
	{
		quote:
			"Dropping the canvas on top of OpenTofu gave us the visual workflow without giving up real IaC.",
		name: "Design partner",
		role: "Founding engineer",
	},
] as const;

const LLM_LINKS = [
	{
		label: "Ask ChatGPT",
		href: "https://chat.openai.com/?q=what%20is%20CloudMan%20visual%20AWS%20infrastructure%20canvas%20OpenTofu%20deploy",
	},
	{
		label: "Ask Claude",
		href: "https://claude.ai/new?q=what%20is%20CloudMan%20visual%20AWS%20infrastructure%20canvas%20OpenTofu%20deploy",
	},
	{
		label: "Ask Gemini",
		href: "https://www.google.com/search?q=CloudMan+visual+AWS+infrastructure+canvas+OpenTofu",
	},
	{
		label: "Ask Perplexity",
		href: "https://perplexity.ai/?q=CloudMan%20visual%20AWS%20infrastructure%20canvas%20OpenTofu",
	},
] as const;

const FOOTER_COLUMNS = [
	{
		title: "Product",
		links: [
			["Dashboard", "/console"],
			["Templates", "/console"],
			["Repo deploys", "/console"],
			["Variables", "/console"],
		],
	},
	{
		title: "Settings",
		links: [
			["AWS connections", "/console"],
			["Servers", "/console"],
			["Help", "/console"],
			["Sign in", "/console"],
		],
	},
	{
		title: "Resources",
		links: [
			["OpenTofu", "https://opentofu.org"],
			["AWS IAM", "https://docs.aws.amazon.com/IAM/latest/UserGuide/"],
			["CloudFormation", "https://docs.aws.amazon.com/cloudformation/"],
		],
	},
] as const;

export default function Home() {
	return (
		<main className="flex flex-col overflow-y-auto bg-white text-stone-900 dark:bg-neutral-950 dark:text-stone-50">
			{/* Announcement + hero */}
			<section className="relative overflow-hidden border-stone-200 border-b dark:border-white/10">
				<div
					aria-hidden
					className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(97,95,255,0.16),transparent_65%)]"
				/>
				<div className="relative mx-auto max-w-5xl px-5 pt-14 pb-10 text-center sm:px-8 sm:pt-20">
					<Link
						href="/console"
						className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white/80 px-3.5 py-1.5 font-mono text-stone-600 text-xs shadow-sm backdrop-blur transition-colors hover:border-stone-300 dark:border-white/15 dark:bg-white/[0.04] dark:text-stone-300"
					>
						<span className="rounded-full bg-indigo-600 px-1.5 py-0.5 font-semibold text-[10px] text-white uppercase tracking-wide">
							New
						</span>
						The AI chat now builds your canvas
						<ArrowRight aria-hidden className="size-3.5" />
					</Link>

					<h1 className="mx-auto mt-7 max-w-4xl text-balance font-semibold text-5xl tracking-tight sm:text-6xl lg:text-7xl">
						Infrastructure for{" "}
						<span className="font-normal font-serif italic">teams</span> who
						ship on{" "}
						<span className="font-normal font-serif text-indigo-600 italic dark:text-indigo-400">
							AWS
						</span>
					</h1>
					<p className="mx-auto mt-6 max-w-2xl text-pretty text-base text-stone-600 sm:text-lg dark:text-stone-300">
						Design your architecture on a canvas, review the generated OpenTofu
						plan, cost and risk, then deploy into your own account — with a
						human approval gate.
					</p>
					<div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
						<Link href="/console" className={PRIMARY_CTA}>
							Open console
							<ArrowRight aria-hidden className="size-4" />
						</Link>
						<Link href="/console" className={SECONDARY_CTA}>
							<PlayCircle aria-hidden className="size-4" />
							Open the console
						</Link>
					</div>
					<p className="mt-4 font-mono text-stone-400 text-xs dark:text-stone-500">
						No credit card · Deploys into your account · Human approval
					</p>
				</div>

				<div className="relative mx-auto max-w-6xl px-5 pb-14 sm:px-8">
					<div className="overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 shadow-2xl dark:border-white/10 dark:bg-neutral-900">
						<img
							src={IMG.hero}
							alt="Illustrated mountain lake backdrop"
							className="h-[240px] w-full object-cover sm:h-[400px]"
						/>
						<div className="relative mx-auto -mt-20 mb-7 w-[min(92%,640px)] rounded-xl border border-stone-200 bg-white/95 p-3 shadow-xl backdrop-blur dark:border-white/15 dark:bg-neutral-900/95">
							<div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5 dark:border-white/10 dark:bg-neutral-950">
								<Sparkles
									aria-hidden
									className="size-4 shrink-0 text-indigo-600 dark:text-indigo-400"
								/>
								<span className="min-w-0 flex-1 truncate text-left text-sm text-stone-500 dark:text-stone-400">
									Describe your stack — “serverless API with Lambda and
									DynamoDB”
								</span>
								<span className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1.5 font-medium text-white text-xs">
									Generate
								</span>
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* Feature rows */}
			<div id="product">
				{FEATURES.map((feature, index) => (
					<section
						key={feature.id}
						id={index === 0 ? "features" : undefined}
						className="border-stone-200 border-b dark:border-white/10"
					>
						<div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
							<div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
								<div className={index % 2 === 1 ? "lg:order-2" : undefined}>
									<p
										className={`font-mono text-xs uppercase tracking-[0.18em] ${feature.accent}`}
									>
										{feature.number} — {feature.eyebrow}
									</p>
									<h2 className="mt-4 text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
										{feature.title}
									</h2>
									<p className="mt-4 max-w-xl text-pretty text-stone-600 dark:text-stone-300">
										{feature.body}
									</p>
									<ul className="mt-8 grid gap-4 sm:grid-cols-2">
										{feature.points.map(([title, body]) => (
											<li key={title} className="flex gap-2.5">
												<Check
													aria-hidden
													className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-400"
												/>
												<div>
													<p className="font-medium text-sm">{title}</p>
													<p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">
														{body}
													</p>
												</div>
											</li>
										))}
									</ul>
									<Link
										href={feature.cta.href}
										className={`mt-8 ${SECONDARY_CTA}`}
									>
										{feature.cta.label}
										<ArrowRight aria-hidden className="size-4" />
									</Link>
								</div>
								<div className="rounded-2xl border border-stone-200 bg-stone-100 p-2 shadow-sm dark:border-white/10 dark:bg-neutral-900">
									<img
										src={feature.light}
										alt={`CloudMan ${feature.eyebrow} preview`}
										className="w-full rounded-xl dark:hidden"
										loading="lazy"
									/>
									<img
										src={feature.dark}
										alt=""
										aria-hidden
										className="hidden w-full rounded-xl dark:block"
										loading="lazy"
									/>
								</div>
							</div>
						</div>
					</section>
				))}
			</div>

			{/* Stats */}
			<section className="border-stone-200 border-b bg-stone-50 dark:border-white/10 dark:bg-white/[0.02]">
				<div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-5 py-12 sm:px-8 md:grid-cols-4">
					{STATS.map(([value, label]) => (
						<div key={label} className="flex flex-col items-center gap-1">
							<span className="font-mono text-3xl tracking-tight sm:text-4xl">
								{value}
							</span>
							<span className="text-center font-mono text-[11px] text-stone-500 uppercase tracking-widest dark:text-stone-400">
								{label}
							</span>
						</div>
					))}
				</div>
			</section>

			{/* Neutral logo strip */}
			<section className="border-stone-200 border-b dark:border-white/10">
				<div className="mx-auto max-w-5xl px-5 py-12 text-center sm:px-8">
					<p className="font-mono text-stone-500 text-xs uppercase tracking-widest dark:text-stone-400">
						Built for teams shipping on AWS
					</p>
					<div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
						{[
							"Northwind",
							"Acme Cloud",
							"Riverstack",
							"Forge Labs",
							"Parcel",
							"Lumen",
						].map((name) => (
							<span
								key={name}
								className="font-serif text-stone-400 text-xl dark:text-stone-500"
							>
								{name}
							</span>
						))}
					</div>
				</div>
			</section>

			{/* Multi-project */}
			<section className="border-stone-200 border-b dark:border-white/10">
				<div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
					<div>
						<p className="font-mono text-indigo-600 text-xs uppercase tracking-[0.18em] dark:text-indigo-400">
							Workspace
						</p>
						<h2 className="mt-4 text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
							Multiple projects,{" "}
							<em className="font-normal font-serif italic">one</em> workspace.
						</h2>
						<p className="mt-4 max-w-xl text-pretty text-stone-600 dark:text-stone-300">
							Keep every product, client and environment isolated, each with its
							own graph versions, deployments and AWS connection. One dashboard
							across all of them.
						</p>
						<ul className="mt-8 grid gap-3">
							{[
								"Isolated graphs and deployment history per project",
								"Per-project OpenTofu state and cost tracking",
								"Repo projects deploy over SSH without an agent",
							].map((item) => (
								<li key={item} className="flex items-start gap-2.5 text-sm">
									<Check
										aria-hidden
										className="mt-0.5 size-4 shrink-0 text-indigo-600 dark:text-indigo-400"
									/>
									{item}
								</li>
							))}
						</ul>
					</div>
					<div className="mx-auto w-full max-w-sm rounded-2xl border border-stone-200 bg-stone-100 p-2 shadow-sm dark:border-white/10 dark:bg-neutral-900">
						<img
							src={IMG.multiLight}
							alt="CloudMan project switcher"
							className="w-full rounded-xl dark:hidden"
							loading="lazy"
						/>
						<img
							src={IMG.multiDark}
							alt=""
							aria-hidden
							className="hidden w-full rounded-xl dark:block"
							loading="lazy"
						/>
					</div>
				</div>
			</section>

			{/* Integrations */}
			<section
				id="docs"
				className="border-stone-200 border-b dark:border-white/10"
			>
				<div className="mx-auto max-w-5xl px-5 py-16 text-center sm:px-8">
					<p className="font-mono text-stone-500 text-xs uppercase tracking-[0.18em] dark:text-stone-400">
						Integrations
					</p>
					<h2 className="mt-4 font-semibold text-4xl tracking-tight sm:text-5xl">
						Works with your stack.
					</h2>
					<p className="mx-auto mt-3 max-w-xl text-stone-600 dark:text-stone-300">
						Real OpenTofu under the hood, deployed into your account — alongside
						the tools you already run.
					</p>
					<div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
						{INTEGRATIONS.map(({ name, icon: Icon }) => (
							<div
								key={name}
								className="flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm dark:border-white/10 dark:bg-white/[0.04]"
							>
								<Icon
									aria-hidden
									className="size-4 text-indigo-600 dark:text-indigo-400"
								/>
								{name}
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Testimonials */}
			<section className="border-stone-200 border-b dark:border-white/10">
				<div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
					<p className="font-mono text-stone-500 text-xs uppercase tracking-[0.18em] dark:text-stone-400">
						Design partners
					</p>
					<h2 className="mt-4 font-semibold text-4xl tracking-tight sm:text-5xl">
						What early teams say.
					</h2>
					<div className="mt-9 grid gap-4 md:grid-cols-3">
						{TESTIMONIALS.map((testimonial) => (
							<figure
								key={testimonial.quote}
								className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-6 dark:border-white/10 dark:bg-white/[0.03]"
							>
								<Quote
									aria-hidden
									className="size-5 text-indigo-600 dark:text-indigo-400"
								/>
								<blockquote className="text-pretty text-sm leading-relaxed">
									{testimonial.quote}
								</blockquote>
								<figcaption className="mt-auto text-sm">
									<span className="font-medium">{testimonial.name}</span>
									<span className="block text-stone-500 dark:text-stone-400">
										{testimonial.role}
									</span>
								</figcaption>
							</figure>
						))}
					</div>
				</div>
			</section>

			{/* Ask your LLM */}
			<section className="border-stone-200 border-b dark:border-white/10">
				<div className="mx-auto max-w-3xl px-5 py-16 text-center sm:px-8">
					<h2 className="font-serif text-4xl italic tracking-tight sm:text-5xl">
						Still wondering?
					</h2>
					<p className="mx-auto mt-3 max-w-xl text-stone-600 dark:text-stone-300">
						Ask your favourite model how CloudMan compares, then make an
						informed decision.
					</p>
					<div className="mt-7 flex flex-wrap justify-center gap-2">
						{LLM_LINKS.map((link) => (
							<a
								key={link.label}
								href={link.href}
								target="_blank"
								rel="noreferrer"
								className={SECONDARY_CTA}
							>
								{link.label}
							</a>
						))}
					</div>
				</div>
			</section>

			{/* Final CTA */}
			<section className="bg-indigo-600 dark:bg-indigo-700">
				<div className="mx-auto max-w-3xl px-5 py-20 text-center sm:px-8">
					<h2 className="font-semibold text-4xl text-white tracking-tight sm:text-5xl">
						Ready to design your next stack?
					</h2>
					<p className="mx-auto mt-4 max-w-xl text-indigo-100">
						Start on the canvas, review the plan, and deploy into your own AWS
						account with an approval gate in the middle.
					</p>
					<div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
						<Link
							href="/console"
							className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 font-medium text-indigo-700 text-sm transition-colors hover:bg-indigo-50"
						>
							Open console
							<ArrowRight aria-hidden className="size-4" />
						</Link>
						<Link
							href="/console"
							className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 px-5 py-2.5 font-medium text-sm text-white transition-colors hover:bg-white/10"
						>
							Open the console
						</Link>
					</div>
				</div>
			</section>

			{/* Footer */}
			<footer className="bg-white dark:bg-neutral-950">
				<div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
					<div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
						<div>
							<Link href="/" className="flex items-center gap-2.5">
								<span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
									<Cloud aria-hidden className="size-4" />
								</span>
								<span className="font-semibold text-[15px] tracking-tight">
									CloudMan
								</span>
							</Link>
							<p className="mt-3 max-w-xs text-sm text-stone-500 dark:text-stone-400">
								Visual AWS infrastructure control plane. Design, review and
								deploy OpenTofu into your own account.
							</p>
						</div>
						{FOOTER_COLUMNS.map((column) => (
							<div key={column.title}>
								<p className="font-mono text-[11px] text-stone-400 uppercase tracking-widest dark:text-stone-500">
									{column.title}
								</p>
								<ul className="mt-3 space-y-2">
									{column.links.map(([label, href]) => (
										<li key={label}>
											<Link
												href={href as Route}
												className="text-sm text-stone-600 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
											>
												{label}
											</Link>
										</li>
									))}
								</ul>
							</div>
						))}
					</div>
					<div className="mt-12 flex flex-col items-center justify-between gap-3 border-stone-200 border-t pt-6 text-stone-500 text-xs sm:flex-row dark:border-white/10 dark:text-stone-400">
						<p>© {new Date().getFullYear()} CloudMan. All rights reserved.</p>
						<p className="flex items-center gap-2 font-mono">
							<ShieldCheck aria-hidden className="size-3.5" />
							Real OpenTofu · Deploys into your account
						</p>
					</div>
				</div>
			</footer>
		</main>
	);
}
