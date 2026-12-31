"use client";

import ProjectForm from "../components/ProjectForm";

export default function CreateProjectPage() {
    return (
        <div className="space-y-6">
            <h1 className="text-lg sm:text-2xl md:text-3xl font-bold whitespace-nowrap truncate">Create New Project</h1>
            <ProjectForm />
        </div>
    );
}
