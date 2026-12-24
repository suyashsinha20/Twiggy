import mongoose, { Schema, Document } from "mongoose";

export type AddressLabel = "Home" | "Work" | "Other";

export interface IAddressDocument extends Document {
  userId: mongoose.Types.ObjectId;
  label: AddressLabel;
  street: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  landmark?: string;
  lat?: number;
  lng?: number;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<IAddressDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    label: {
      type: String,
      enum: ["Home", "Work", "Other"],
      required: true,
      default: "Home",
    },
    street: {
      type: String,
      required: true,
      trim: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
    },
    pincode: {
      type: String,
      required: true,
      match: /^[1-9][0-9]{5}$/,
    },
    landmark: {
      type: String,
      trim: true,
    },
    lat: {
      type: Number,
      min: -90,
      max: 90,
    },
    lng: {
      type: Number,
      min: -180,
      max: 180,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "addresses",
  },
);

addressSchema.index({ userId: 1, isDefault: -1, createdAt: -1 });

const Address = mongoose.model<IAddressDocument>("Address", addressSchema);

export default Address;
