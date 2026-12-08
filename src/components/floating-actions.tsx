import { motion } from "framer-motion";
import { Phone, MessageCircle } from "lucide-react";
import { SITE, whatsappHref, supportTelHref } from "@/lib/site";

export function FloatingActions() {
  return (
    <div className="fixed bottom-24 right-3 md:bottom-5 md:right-5 z-40 flex flex-col gap-2.5">
      <motion.a
        href={whatsappHref()}
        target="_blank"
        rel="noopener noreferrer"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
        whileHover={{ scale: 1.08 }}
        className="flex h-10 w-10 md:h-12 md:w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-elegant"
        aria-label="Chat on WhatsApp"
      >
        <MessageCircle className="h-4 w-4 md:h-5 md:w-5" />
      </motion.a>
      <motion.a
        href={supportTelHref()}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.55, type: "spring", stiffness: 200 }}
        whileHover={{ scale: 1.08 }}
        className="flex h-10 w-10 md:h-12 md:w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-glow text-primary-foreground shadow-elegant"
        aria-label={`Customer Care ${SITE.supportPhone}`}
        title={`Customer Care: ${SITE.supportPhone}`}
      >
        <Phone className="h-4 w-4 md:h-5 md:w-5" />
      </motion.a>
    </div>
  );
}
