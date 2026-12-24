import mongoose , {Schema} from "mongoose";
export interface IAddress {
    street: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
    landmark?: string;
}
export interface IUser extends Document {
    name : string ; 
    email : string ;
    passwordHash : string ;
    address : IAddress ;
    dietaryPreference: "veg" | "nonveg" | "jain";
    allergens : string[];
    defaultBudget : number ;
    isActive : Boolean ;
    createdAt :Date ;
    updatedAt : Date ;
}
const addressSchema = new Schema<IAddress>({
     
        street: {
            type: String,
            required: true,
            trim: true
        },

        area: {
            type: String,
            required: true,
            trim: true
        },

        city: {
            type: String,
            required: true,
            trim: true
        },

        state: {
            type: String,
            required: true,
            trim: true
        },

        pincode: {
            type: String,
            required: true,
            match: /^[1-9][0-9]{5}$/
        },

        landmark: {
            type: String,
            trim: true
        }
    },
    {
        _id: false
    });

const userSchema = new Schema<IUser>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            index: true
        },

        passwordHash: {
            type: String,
            required: true,
            select: false
        },

        address: {
            type: addressSchema,
            required: true
        },

        dietaryPreference: {
            type: String,
            enum: ["veg", "nonveg", "jain"],
            required: true,
            default: "veg"
        },

        allergens: {
            type: [String],
            default: []
        },

        defaultBudget: {
            type: Number,
            required: true,
            min: 1,
            default: 300
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        collection: "users"
    });
const User = mongoose.model<IUser>("User" , userSchema) 
export default User ;



