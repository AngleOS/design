// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { welcome, type WelcomeProps } from "../src/templates/welcome.js";
import { angleTheme } from "../src/theme.js";

export default function Welcome(props: WelcomeProps) {
  return <welcome.Email {...props} theme={angleTheme} />;
}

Welcome.PreviewProps = welcome.sample;
