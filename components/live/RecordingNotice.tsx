export function RecordingNotice({ className }: { className?: string }) {
  return (
    <p className={className} data-recording-notice>
      <strong>Zoom recording planned.</strong> BAYSE may publish the class as a member replay after review.
      Keep your camera off and microphone muted to take part without sharing your picture or voice.
    </p>
  );
}
