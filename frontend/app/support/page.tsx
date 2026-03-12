"use client";

import Image from "next/image";
import Link from "next/link";
import { Coffee, ExternalLink, Github, Linkedin } from "lucide-react";

import upiQrImage from "../../krishan-upi-qr.jpeg";

const supportProfile = {
  name: "Krishan Kant Sharma",
  github: "https://github.com/pydevkrishna",
  linkedin: "https://www.linkedin.com/in/krishan-kant-sharma-278068258/",
};

export default function SupportPage() {
  return (
    <div className="pb-14 pt-6">
      <section className="panel-strong overflow-hidden rounded-[2rem] px-6 py-8 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="max-w-2xl">
            <p className="text-sm uppercase tracking-[0.3em] text-accent/75">Support the builder</p>
            <h1 className="mt-3 text-3xl font-semibold text-white sm:text-4xl">Buy me a coffee</h1>
            <p className="mt-4 text-sm leading-8 text-muted-strong sm:text-base">
              I built RepoFriend as a public project to get better at full-stack AI systems. If you found it useful and
              want to support my work, you can scan the QR below and buy me a coffee.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={supportProfile.github}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
              >
                <Github className="size-4" />
                GitHub
                <ExternalLink className="size-4" />
              </Link>
              <Link
                href={supportProfile.linkedin}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
              >
                <Linkedin className="size-4" />
                LinkedIn
                <ExternalLink className="size-4" />
              </Link>
            </div>

            <div className="mt-6 rounded-[1.35rem] border border-accent/20 bg-accent/10 p-4">
              <p className="text-xs uppercase tracking-[0.22em] text-accent/80">Direct support</p>
              <p className="mt-3 text-sm leading-7 text-muted-strong">
                I wanted to keep this simple: just my UPI QR, plus my GitHub and LinkedIn if you want to follow the
                project or reach out directly.
              </p>
            </div>
          </div>

          <article className="interactive-card rounded-[1.7rem] border border-white/10 bg-white/5 p-5">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-accent">
                <Coffee className="size-5" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-accent/75">UPI support</p>
                <h2 className="mt-1 text-xl font-semibold text-white">Scan to buy me a coffee</h2>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-[1.35rem] border border-white/10 bg-white p-4">
              <Image
                src={upiQrImage}
                alt={`${supportProfile.name} UPI QR code`}
                width={720}
                height={720}
                className="h-auto w-full object-cover"
              />
            </div>

            <p className="mt-5 text-sm leading-7 text-muted-strong">
              There is no gateway or checkout flow here, just a direct support option. If you would rather connect than
              donate, my GitHub and LinkedIn are right above.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
