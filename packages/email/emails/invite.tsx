// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { invite, type InviteProps } from "../src/templates/invite.js";
import { angleTheme } from "../src/theme.js";

export default function Invite(props: InviteProps) {
  return <invite.Email {...props} theme={angleTheme} />;
}

Invite.PreviewProps = invite.sample;
