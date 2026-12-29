import { Types } from 'mongoose';

export interface ILightBox {
    id: string; // mirror of _id
    buyerId: Types.ObjectId; // ref → Users
    artworks: Types.ObjectId[]; // list of Artwork IDs
    createdAt: Date;
    updatedAt: Date;
}

