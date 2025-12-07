import mongoose from "mongoose";

const MessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    }
  },
  { _id: false, timestamps: true }
);

const ChatSessionSchema = new mongoose.Schema(
  {
    chatId: {
      type: String,
      required: true,
      index: true,
      unique: true
    },
    messages: [MessageSchema]
  },
  {
    timestamps: true
  }
);

export const ChatSession =
  mongoose.models.ChatSession ||
  mongoose.model("ChatSession", ChatSessionSchema);
