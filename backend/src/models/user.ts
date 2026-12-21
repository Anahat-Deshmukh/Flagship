import mongoose, { type Model, type Types } from 'mongoose'

export interface UserDocument {
  _id: Types.ObjectId
  name: string
  email: string
  passwordHash: string
  createdAt: Date
  updatedAt: Date
}

export interface UserModel extends Model<UserDocument> {
  findByEmail(email: string): Promise<UserDocument | null>
}

export const userSchema = new mongoose.Schema<UserDocument, UserModel>(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
)

userSchema.index({ email: 1 }, { unique: true })

userSchema.static('findByEmail', async function (this: UserModel, email: string) {
  return this.findOne({ email }).select('+passwordHash').lean()
})
