import Address, {
  AddressLabel,
  IAddressDocument,
} from "../models/address.model.js";
import type {
  CreateAddressInput,
  UpdateAddressInput,
} from "../validators/address.validator.js";

export class AddressError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AddressError";
    this.statusCode = statusCode;
  }
}

export interface AddressResponse {
  id: string;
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

const formatAddress = (doc: IAddressDocument | any): AddressResponse => {
  return {
    id: doc._id.toString(),
    label: doc.label,
    street: doc.street,
    area: doc.area,
    city: doc.city,
    state: doc.state,
    pincode: doc.pincode,
    ...(doc.landmark !== undefined ? { landmark: doc.landmark } : {}),
    ...(doc.lat !== undefined ? { lat: doc.lat } : {}),
    ...(doc.lng !== undefined ? { lng: doc.lng } : {}),
    isDefault: Boolean(doc.isDefault),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

export const AddAddress = async (
  userId: string,
  input: CreateAddressInput,
): Promise<AddressResponse> => {
  const existingCount = await Address.countDocuments({ userId });
  const shouldBeDefault = existingCount === 0 ? true : Boolean(input.isDefault);

  if (shouldBeDefault && existingCount > 0) {
    await Address.updateMany({ userId }, { $set: { isDefault: false } });
  }

  const address = await Address.create({
    userId,
    label: input.label,
    street: input.street,
    area: input.area,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
    ...(input.lat !== undefined ? { lat: input.lat } : {}),
    ...(input.lng !== undefined ? { lng: input.lng } : {}),
    isDefault: shouldBeDefault,
  });

  return formatAddress(address);
};

export const GetAddresses = async (
  userId: string,
): Promise<AddressResponse[]> => {
  const addresses = await Address.find({ userId })
    .sort({ isDefault: -1, createdAt: -1 })
    .lean();

  return addresses.map(formatAddress);
};

export const UpdateAddress = async (
  userId: string,
  addressId: string,
  input: UpdateAddressInput,
): Promise<AddressResponse> => {
  const address = await Address.findOne({ _id: addressId, userId });

  if (!address) {
    throw new AddressError("Address not found", 404);
  }

  if (input.isDefault === true) {
    await Address.updateMany(
      { userId, _id: { $ne: addressId } },
      { $set: { isDefault: false } },
    );
  }

  if (input.label !== undefined) address.label = input.label;
  if (input.street !== undefined) address.street = input.street;
  if (input.area !== undefined) address.area = input.area;
  if (input.city !== undefined) address.city = input.city;
  if (input.state !== undefined) address.state = input.state;
  if (input.pincode !== undefined) address.pincode = input.pincode;
  if (input.landmark !== undefined) address.landmark = input.landmark;
  if (input.lat !== undefined) address.lat = input.lat;
  if (input.lng !== undefined) address.lng = input.lng;
  if (input.isDefault !== undefined) address.isDefault = input.isDefault;

  await address.save();

  return formatAddress(address);
};

export const DeleteAddress = async (
  userId: string,
  addressId: string,
): Promise<{ deletedId: string }> => {
  const deleted = await Address.findOneAndDelete({ _id: addressId, userId });

  if (!deleted) {
    throw new AddressError("Address not found", 404);
  }

  if (deleted.isDefault) {
    const fallback = await Address.findOne({ userId }).sort({ createdAt: -1 });
    if (fallback) {
      fallback.isDefault = true;
      await fallback.save();
    }
  }

  return { deletedId: addressId };
};

export const SetDefaultAddress = async (
  userId: string,
  addressId: string,
): Promise<AddressResponse> => {
  const address = await Address.findOne({ _id: addressId, userId });

  if (!address) {
    throw new AddressError("Address not found", 404);
  }

  await Address.updateMany(
    { userId, _id: { $ne: addressId } },
    { $set: { isDefault: false } },
  );

  address.isDefault = true;
  await address.save();

  return formatAddress(address);
};
