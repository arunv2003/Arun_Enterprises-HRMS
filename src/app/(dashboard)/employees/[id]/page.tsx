import React from 'react';
import { EmployeeProfileView } from '@/views/employees/EmployeeProfileView';

interface EmployeeProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function EmployeeProfilePage({
  params,
}: EmployeeProfilePageProps) {
  const { id } = await params;
  return <EmployeeProfileView employeeId={id} />;
}
