import mongoose , {Schema} from "mongoose";
import { required } from "zod/mini";

const restaurantSchema = new Schema(
    {
        id: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        city: {
            type: String,
            required: true,
            index: true
        },

        cuisine: {
            type: String,
            required: true,
            index: true
        },

        description: {
            type: String,
            default: ""
        },

        lat: {
            type: Number,
            required: true
        },

        lng: {
            type: Number,
            required: true
        },

        rating: {
            type: Number,
            required: true,
            min: 0,
            max: 5
        },

        open_hours: {
            type: String,
            required: true
        },

        is_open: {
            type: Boolean,
            required: true,
            index: true
        },

        price_band: {
            type: Number,
            required: true,
            min: 1,
            max: 4
        }
    },
    {
        timestamps: true,
        collection: "restaurants"
    }
);
restaurantSchema.index({
    city : 1 ,
    cuisine : 1  ,
    rating : -1
});
const Restraunt = mongoose.model("Restraunt" , restaurantSchema) ;
export default Restraunt ;
