/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose from 'mongoose';

const RefreshTokenSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      select: false,
    },
    image: {
      type: String,
    },
    emailVerified: {
      type: Date,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    phone: {
      type: String,
    },
    callDeviceToken: {
      type: String,
      index: true,
      sparse: true,
    },
    callDevicePhone: {
      type: String,
    },
    callDeviceName: {
      type: String,
    },
    callDeviceLastSeenAt: {
      type: Date,
    },
    callDevicePreferredSim: {
      type: Number,
      default: 0,
    },
    callDeviceSims: [
      {
        slot: { type: Number },
        carrier: { type: String },
        number: { type: String },
        subscriptionId: { type: Number },
      },
    ],
    autoStatusSmsEnabled: {
      type: Boolean,
      default: true,
    },
    callDeviceAutoSpeaker: {
      type: Boolean,
      default: false,
    },
    refreshTokens: [RefreshTokenSchema],
  },
  {
    timestamps: true,
  }
);

// Performance indexes for user queries
UserSchema.index({ role: 1 }); // For role-based filtering
UserSchema.index({ name: 'text', email: 'text' }); // For text search

// Clean up expired refresh tokens
UserSchema.methods.cleanExpiredTokens = function () {
  this.refreshTokens = this.refreshTokens.filter(
    (token: any) => token.expiresAt > new Date()
  );
};

export default mongoose.models.User || mongoose.model('User', UserSchema);