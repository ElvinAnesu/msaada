import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, requireAuth, zodFirstError } from "@/lib/api-helpers";
import { sendMail } from "@/lib/email/smtp";

const testEmailSchema = z.object({
  to: z.string().trim().email("Please enter a valid test recipient email"),
});

export async function POST(request: NextRequest) {
  const auth = await requireAuth(["admin"]);
  if (auth instanceof Response) return auth;

  try {
    const body = await request.json();
    const parsed = testEmailSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(zodFirstError(parsed.error));
    }

    const result = await sendMail({
      to: parsed.data.to,
      subject: "TEST EMAIL from help desk",
      text: "TEST EMAIL from help desk",
    });

    return apiSuccess({
      success: true,
      message: "Test email sent",
      messageId: result.messageId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send test email";
    return apiError(message, 500);
  }
}
