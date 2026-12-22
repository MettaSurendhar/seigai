import { Link } from "react-router-dom";
import { AppBar } from "../components/ui/AppBar";
import { useTitle } from "../lib/useTitle";

/** What Seigai is and how a judge can try it with two browser tabs. */
export function About() {
  useTitle("About");
  return (
    <div className="page-glow min-h-dvh">
    <AppBar><Link to="/" className="btn btn-ghost">Talks</Link></AppBar>
    <main id="main" className="px-4 py-10 sm:px-6">
    <article className="mx-auto max-w-3xl space-y-6 text-lg">
      <h1 className="text-3xl font-bold">About Seigai</h1>
      <p className="text-muted">
        <span lang="ta">சைகை</span> (seigai) is Tamil for &quot;sign&quot; or &quot;gesture&quot;.
      </p>
      <p>
        Seigai gives a Deaf presenter a live spoken voice they control. The presenter signs naturally in ASL to a camera.
        Sign-Speak&apos;s IRIS 5 model translates it to English in real time. Seigai fixes names and technical terms using
        the presenter&apos;s slides, glossary and rehearsal corrections, and the room hears it as natural speech. Audience
        questions come back to the presenter as live captions.
      </p>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Try it in about 5 minutes</h2>
        <ol className="list-decimal space-y-2 pl-6">
          <li>
            Open <Link to="/" className="font-semibold text-plum-11 underline underline-offset-4">Talks</Link>. No sign-in:
            you get your own copy of &quot;Demo talk&quot; on this device.
          </li>
          <li>
            Choose <strong>Rehearse</strong> on &quot;Demo talk&quot;. Correct a take (&quot;cafka&quot; becomes &quot;Kafka&quot;) and
            see the rule appear under <strong>Learned</strong>. Press <strong>Preview voice</strong> in the Voice tab.
          </li>
          <li>
            Choose <strong>Go live</strong>, then how the audience listens:
            <ul className="mt-1 list-disc space-y-1 pl-6">
              <li><strong>Personal devices</strong>: open the room link or scan the QR code with your phone, or a second tab, and press <strong>Join and turn on sound</strong>.</li>
              <li><strong>Room speakers</strong>: this computer plays the voice. Press <strong>Play test sound</strong> and watch the level bar; open the caption screen in a second window.</li>
            </ul>
          </li>
          <li>
            Press <strong>Start presenting</strong> and sign to the camera, or type a line to speak. Captions follow on the
            audience devices. Press <kbd className="kbd">H</kbd> to hold the voice; press it again to resume.
          </li>
          <li>
            On the phone, press <strong>Raise hand to ask</strong>, ask a question and press <strong>Send</strong>. It appears
            live under <strong>Questions</strong> on the presenter screen.
          </li>
        </ol>
        <p>The site may take about a minute to wake up on the first visit.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">How it works</h2>
        <p>
          Camera → Sign-Speak IRIS 5 over WebRTC (continuous recognition and sign activity detection) → context fixer
          (personal dictionary, glossary and slide terms) → voice queue with send delay and hold → Sign-Speak text to
          speech → every audience device. Questions use Sign-Speak real-time speech recognition, one asker at a time.
          Rehearsal corrections are sent to Sign-Speak as feedback.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Privacy</h2>
        <p>
          The presenter&apos;s camera video goes only to Sign-Speak for recognition; Seigai does not store video. An
          audience member&apos;s voice is only used to caption their question and is not recorded or stored.
        </p>
        <p>
          There are no accounts. Each browser gets a random device id, so your talks stay separate from other people&apos;s.
          Seigai counts which features are used, with the device type, operating system, browser, screen size, language
          and time zone, to show how the app is used. It does not store names, IP addresses, transcripts, audio or video,
          and it counts nothing when the browser sends Do Not Track or Global Privacy Control.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Accessibility</h2>
        <p>
          Presenter pages never rely on sound: every state has a visible label. All controls work with the keyboard
          (press <kbd className="kbd">?</kbd> on the live page for shortcuts). Captions use live regions for screen readers, text size is
          adjustable, and the app follows your light or dark setting and reduced-motion preference.
        </p>
      </section>
    </article>
    </main>
    </div>
  );
}
