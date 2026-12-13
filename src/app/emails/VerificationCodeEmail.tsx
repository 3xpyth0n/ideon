import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Text,
} from "@react-email/components";
import * as React from "react";

interface VerificationCodeEmailProps {
  code: string;
}

export const VerificationCodeEmail = ({ code }: VerificationCodeEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Your Ideon verification code</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Verify your email</Heading>
          <Text style={text}>
            Enter this code in Ideon to confirm your address:
          </Text>
          <Text style={codeStyle}>{code}</Text>
          <Hr style={hr} />
          <Text style={footer}>
            If you did not request this code, you can safely ignore this email.
            The code will expire in 15 minutes.
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export default VerificationCodeEmail;

const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const h1 = {
  color: "#333",
  fontSize: "24px",
  fontWeight: "bold",
  textAlign: "center" as const,
  margin: "30px 0",
};

const text = {
  color: "#333",
  fontSize: "16px",
  lineHeight: "26px",
  padding: "0 40px",
};

const hr = {
  borderColor: "#e6ebf1",
  margin: "20px 0",
};

const footer = {
  color: "#8898aa",
  fontSize: "12px",
  lineHeight: "16px",
  padding: "0 40px",
};

const codeStyle = {
  color: "#000",
  fontSize: "32px",
  fontWeight: "bold",
  letterSpacing: "8px",
  textAlign: "center" as const,
};
