import { pollComfyUi, pollLocalRest, submitComfyUi, submitLocalRest } from "./local-gpu";
import {
  pollFal,
  pollGoogle,
  pollOpenAI,
  pollReplicate,
  submitFal,
  submitGoogle,
  submitOpenAI,
  submitReplicate,
  submitRunware,
} from "./third-party";
import type { PollContext, ProviderContext, ProviderPollResult, ProviderSubmitResult } from "./types";

export async function submitWithProvider(ctx: ProviderContext): Promise<ProviderSubmitResult> {
  switch (ctx.model.provider) {
    case "fal":
      return submitFal(ctx);
    case "replicate":
      return submitReplicate(ctx);
    case "google":
      return submitGoogle(ctx);
    case "runware":
      return submitRunware(ctx);
    case "openai":
      return submitOpenAI(ctx);
    case "comfyui":
      return submitComfyUi(ctx);
    case "local_api":
      return submitLocalRest(ctx);
    default:
      throw new Error(`Unsupported provider: ${ctx.model.provider}`);
  }
}

export async function pollWithProvider(ctx: PollContext): Promise<ProviderPollResult> {
  switch (ctx.model.provider) {
    case "fal":
      return pollFal(ctx);
    case "replicate":
      return pollReplicate(ctx);
    case "google":
      return pollGoogle(ctx);
    case "openai":
      return pollOpenAI(ctx);
    case "comfyui":
      return pollComfyUi(ctx);
    case "local_api":
      return pollLocalRest(ctx);
    case "runware":
      return { status: "failed", error: "Runware jobs resolve synchronously" };
    default:
      return { status: "failed", error: `Unsupported provider: ${ctx.model.provider}` };
  }
}
