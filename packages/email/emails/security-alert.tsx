// The preview `npm run dev` (React Email's `email dev`) shows: the template in Angle's theme, with its sample props.
import { securityAlert, type SecurityAlertProps } from "../src/templates/security-alert.js";
import { angleTheme } from "../src/theme.js";

export default function SecurityAlert(props: SecurityAlertProps) {
  return <securityAlert.Email {...props} theme={angleTheme} />;
}

SecurityAlert.PreviewProps = securityAlert.sample;
