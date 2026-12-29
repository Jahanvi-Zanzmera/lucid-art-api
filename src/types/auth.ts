import { Types } from 'mongoose';
import { IUser } from '../interface/user.interface';

/** The signed-in account attached to a request. */
export type AuthUser = Omit<IUser, 'id' | 'secretId'> & { _id: Types.ObjectId };
