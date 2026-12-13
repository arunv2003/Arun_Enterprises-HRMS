import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';

export interface IEmployee extends Document {
  employeeCode: string;
  firstName: string;
  lastName: string;
  profilePhoto?: string;
  email: string;
  mobileNumber: string;
  dateOfBirth?: Date;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  maritalStatus?: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
  bloodGroup?: string;
  address?: {
    currentAddress?: string;
    permanentAddress?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  department?: Types.ObjectId;
  designation?: Types.ObjectId;
  branch?: Types.ObjectId;
  shift?: Types.ObjectId;
  reportingManager?: Types.ObjectId;
  joiningDate: Date;
  employmentType: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';
  employmentStatus: 'ACTIVE' | 'PROBATION' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
  salaryInfo?: {
    ctc?: number;
    basicSalary?: number;
    hra?: number;
    allowances?: number;
    salaryStructure?: Types.ObjectId;
  };
  bankInfo?: {
    accountHolderName?: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branchName?: string;
    panNumber?: string;
    uanNumber?: string;
    esicNumber?: string;
  };
  documents: Array<{
    title: string;
    type: string;
    url: string;
    publicId?: string;
    uploadedAt: Date;
  }>;
  educationDetails: Array<{
    degree: string;
    institution: string;
    fieldOfStudy?: string;
    startYear?: number;
    endYear?: number;
    grade?: string;
  }>;
  experienceDetails: Array<{
    company: string;
    designation: string;
    startDate: Date;
    endDate?: Date;
    description?: string;
  }>;
  user?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    employeeCode: {
      type: String,
      required: [true, 'Employee code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    profilePhoto: { type: String, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    mobileNumber: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'] },
    maritalStatus: {
      type: String,
      enum: ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'],
    },
    bloodGroup: { type: String, trim: true },
    address: {
      currentAddress: { type: String, trim: true },
      permanentAddress: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      country: { type: String, trim: true, default: 'India' },
      postalCode: { type: String, trim: true },
    },
    emergencyContact: {
      name: { type: String, trim: true },
      relationship: { type: String, trim: true },
      phone: { type: String, trim: true },
    },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    designation: { type: Schema.Types.ObjectId, ref: 'Designation' },
    branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
    shift: { type: Schema.Types.ObjectId, ref: 'Shift' },
    reportingManager: { type: Schema.Types.ObjectId, ref: 'Employee' },
    joiningDate: { type: Date, required: true },
    employmentType: {
      type: String,
      enum: ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'],
      default: 'FULL_TIME',
    },
    employmentStatus: {
      type: String,
      enum: ['ACTIVE', 'PROBATION', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'],
      default: 'ACTIVE',
    },
    salaryInfo: {
      type: {
        ctc: { type: Number, min: 0 },
        basicSalary: { type: Number, min: 0 },
        hra: { type: Number, min: 0 },
        allowances: { type: Number, min: 0 },
        salaryStructure: { type: Schema.Types.ObjectId, ref: 'SalaryStructure' },
      },
      select: false,
    },
    bankInfo: {
      type: {
        accountHolderName: { type: String, trim: true },
        bankName: { type: String, trim: true },
        accountNumber: { type: String, trim: true },
        ifscCode: { type: String, trim: true, uppercase: true },
        branchName: { type: String, trim: true },
        panNumber: { type: String, trim: true, uppercase: true },
        uanNumber: { type: String, trim: true },
        esicNumber: { type: String, trim: true },
      },
      select: false,
    },
    documents: [
      {
        title: { type: String, required: true, trim: true },
        type: { type: String, required: true, trim: true },
        url: { type: String, required: true },
        publicId: { type: String },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    educationDetails: [
      {
        degree: { type: String, required: true, trim: true },
        institution: { type: String, required: true, trim: true },
        fieldOfStudy: { type: String, trim: true },
        startYear: { type: Number },
        endYear: { type: Number },
        grade: { type: String, trim: true },
      },
    ],
    experienceDetails: [
      {
        company: { type: String, required: true, trim: true },
        designation: { type: String, required: true, trim: true },
        startDate: { type: Date, required: true },
        endDate: { type: Date },
        description: { type: String, trim: true },
      },
    ],
    user: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

EmployeeSchema.index({ department: 1, employmentStatus: 1 });
EmployeeSchema.index({ branch: 1 });
EmployeeSchema.index({ reportingManager: 1 });
EmployeeSchema.index({ firstName: 'text', lastName: 'text', employeeCode: 'text', email: 'text' });

if (process.env.NODE_ENV !== 'production' && mongoose.models.Employee) {
  mongoose.deleteModel('Employee');
}

export const Employee: Model<IEmployee> =
  mongoose.models.Employee ||
  mongoose.model<IEmployee>('Employee', EmployeeSchema);
