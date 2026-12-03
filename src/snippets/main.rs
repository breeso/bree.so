mod rules {
    bree::rules!("rules");
}

use rules::free_shipping::{self, Country, Input};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let engine = bree::Engine::embedded(&rules::RULES)?;

    let decision = free_shipping::decide(&engine, &Input {
        order_total_cents: 8_000,
        country: Country::Ca,
    })?;

    println!("free shipping: {}", decision.output.free);
    Ok(())
}
