import mongoose, { type Document, type Model } from 'mongoose'

export interface UserDocument extends Document {
  name: string
  email: string
  passwordHash: string
  createdAt: Date
  updatedAt: Date
}

export interface UserModel extends Model<UserDocument> {
  findByEmail(email: string): Promise<UserDocument | null>
}

const schema = new mongoose.Schema<UserDocument, UserModel>(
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
    passwordHash: { type: String, required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
)

schema.index({ email: 1 }, { unique: true })

schema.static('findByEmail', async function (this: UserModel, email: string) {
  return this.findOne({ email }).lean<UserDocument | null>()
})

export const User = mongoose.model<UserDocument, UserModel>('User', schema)
