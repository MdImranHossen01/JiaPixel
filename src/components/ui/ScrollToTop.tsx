"use client";

import React, { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export const ScrollToTop = () => {
    const [isVisible, setIsVisible] = useState(false);
    const [progress, setProgress] = useState(0);

    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.scrollY;
            const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;

            // Calculate progress percentage
            const scrollProgress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
            setProgress(scrollProgress);

            // Show button after 300px
            if (scrollTop > 300) {
                setIsVisible(true);
            } else {
                setIsVisible(false);
            }
        };

        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    };

    // SVG Cylinder configuration
    const radius = 14;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (progress / 100) * circumference;

    return (
        <div
            className={cn(
                "fixed bottom-3 right-3 z-50 transition-all duration-300 transform",
                isVisible ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0 pointer-events-none"
            )}
        >
            <button
                onClick={scrollToTop}
                className="relative flex items-center justify-center w-10 h-10 bg-background rounded-full shadow-lg hover:shadow-xl transition-shadow group cursor-pointer"
                aria-label="Scroll to top"
            >
                {/* Progress Circle Background */}
                <svg viewBox="0 0 36 36" className="absolute inset-0 w-full h-full -rotate-90 text-muted-foreground/15">
                    <circle
                        cx="18"
                        cy="18"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                    />
                </svg>

                {/* Progress Circle Indicator */}
                <svg viewBox="0 0 36 36" className="absolute inset-0 w-full h-full -rotate-90 text-primary">
                    <circle
                        cx="18"
                        cy="18"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        className="transition-all duration-100 ease-out"
                        strokeLinecap="round"
                    />
                </svg>

                {/* Arrow Icon */}
                <ArrowUp
                    size={16}
                    className="text-foreground group-hover:text-primary transition-colors z-10"
                />
            </button>
        </div>
    );
};
