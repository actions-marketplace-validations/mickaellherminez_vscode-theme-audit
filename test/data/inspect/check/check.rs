// Parses a small configuration file
use std::collections::HashMap;
use std::fs;

const MAX_DEPTH: usize = 8;
const SEPARATOR: &str = "equals";

/// One value of the file.
#[derive(Debug, Clone)]
pub enum Value {
    Text(String),
    Number(f64),
}

trait Describe {
    fn describe(&self) -> String;
}

pub struct Config<'a> {
    name: &'a str,
    values: HashMap<String, Value>,
}

impl<'a> Config<'a> {
    pub fn new(title: &'a str) -> Self {
        Self { name: title, values: HashMap::new() }
    }

    fn insert(&mut self, line: &str, depth: usize) -> Result<(), String> {
        if depth >= MAX_DEPTH {
            return Err(String::from("too deep"));
        }
        let (key, raw) = line.split_once(SEPARATOR).ok_or("no separator")?;
        let value = match raw.trim().parse::<f64>() {
            Ok(number) => Value::Number(number),
            Err(_) => Value::Text(raw.to_string()),
        };
        self.values.insert(key.to_string(), value); // the last one wins
        Ok(())
    }
}

impl Describe for Config<'_> {
    fn describe(&self) -> String {
        format!("{} has {} values", self.name, self.values.len())
    }
}

fn largest<T: PartialOrd + Copy>(items: &[T]) -> Option<T> {
    let mut best = *items.first()?;
    for item in items.iter().skip(1) {
        while *item > best {
            best = *item;
            break;
        }
    }
    Some(best)
}

fn run(path: &str) -> Result<usize, String> {
    let text = fs::read_to_string(path).map_err(|error| error.to_string())?;
    let mut config = Config::new("main");
    let mut count = 0;
    loop {
        let Some(line) = text.lines().nth(count) else { break };
        config.insert(line, 0x02)?;
        count += 1;
    }
    let half = 0.5_f64 * count as f64;
    let double = |n: f64| n * 2.0;
    println!("half {}", double(half));
    if let Some(value) = config.values.get("port") {
        drop(value.clone());
    } else if largest(&[1, 2]).is_none() {
        return Err(config.describe());
    }
    Ok(count)
}
