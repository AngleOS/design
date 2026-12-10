// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { digest, type DigestProps } from "../src/templates/digest.js";
import { angleTheme } from "../src/theme.js";

export default function Digest(props: DigestProps) {
  return <digest.Email {...props} theme={angleTheme} />;
}

Digest.PreviewProps = digest.sample;
