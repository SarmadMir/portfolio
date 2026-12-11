import { Pending } from "@/components/ui/Pending";
import { Section } from "./Section";

/** Play has a row in the object ledger and an item in the taskbar, and no mockup yet. A titled placeholder until it has one. */
export function Play() {
  return (
    <Section id="play" title="Play">
      <p className="type-body-lg mt-6 md:mt-12">
        <Pending>[placeholder: games, and the field as the Beats visualiser]</Pending>
      </p>
    </Section>
  );
}
