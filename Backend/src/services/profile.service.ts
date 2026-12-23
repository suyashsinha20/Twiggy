import User from "../models/user.model.js";
import type { UpdateProfileInput } from "../validators/auth.validator.js";

// GET USER PROFILE
export const GetUserProfile = async (userId: string) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new Error("User not found");
  }

  return user;
};

// UPDATE USER PROFILE
export const UpdateUserProfile = async (
  userId: string,
  data: UpdateProfileInput,
) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: data },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!user) {
    throw new Error("User not found");
  }

  return user;
};
