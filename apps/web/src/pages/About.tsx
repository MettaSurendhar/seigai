import { Link } from "react-router-dom";
import { AppBar } from "../components/ui/AppBar";
import { useTitle } from "../lib/useTitle";

/** What SignStage is and how a judge can try it with two browser tabs. */
export function About() {
  useTitle("About");
  return (
    <div className="page-glow min-h-dvh">
    <AppBar><Link to="/" className="btn btn-ghost">Talks</Link></AppBar>
    <main id="main" className="px-4 py-10 sm:px-6">
    <article className="mx-auto max-w-3xl space-y-6 text-lg">
      <h1 className="text-3xl font-bold">About SignStage</h1>
      <p>
        SignStage gives a Deaf presenter a live spoken voice they control. The presenter signs naturally in ASL to a camera.
        Sign-Speak&apos;s IRIS 5 model translates it to English in real time. SignStage fixes names and technical terms using
        the presenter&apos;s slides, glossary and rehearsal corrections, and the room hears it as natural speech. Audience
        questions come back to the presenter as live captions.
      </p>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Try it with two tabs (about 5 minutes)</h2>
        <ol className="list-decimal space-y-2 pl-6">
          <li>
            Open <Link to="/" className="font-semibold text-plum-11 underline underline-offset-4">the home page</Link> and enter the judge passcode from the submission form.
          </li>
          <li>
            Choose <strong>Rehearse</strong> on &quot;Demo talk&quot;. Add a glossary term, correct a take (&quot;cafka&quot; →
            &quot;Kafka&quot;) and see the rule appear in the dictionary. Press <strong>Preview voice</strong>.
          </li>
          <li>
            Choose <strong>Go live</strong>. Press the <strong>Room</strong> button to see the room code and QR code.
          </li>
          <li>
            Open the audience link in a second tab or on your phone and press <strong>Join and turn on sound</strong>.
          </li>
          <li>
            In the presenter tab press <strong>Start</strong> and sign to the camera (or type a line to speak). The audience
            tab plays the voice and shows captions. Press <kbd className="kbd">H</kbd> to hold the voice; press it again to resume.
          </li>
          <li>
            In the audience tab press <strong>Raise hand</strong>, ask a question, and press <strong>Send</strong>. It appears
            live in the presenter&apos;s Questions panel.
          </li>
        </ol>
        <p>The free host may take about a minute to wake up on the first visit.</p>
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
          The presenter&apos;s camera video goes only to Sign-Speak for recognition; SignStage does not store video. An
          audience member&apos;s voice is only used to caption their question and is not recorded or stored.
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
